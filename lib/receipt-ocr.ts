import { createWorker } from "tesseract.js";
import { resolveBucketForCategory } from "./allocation-engine";

export interface ReceiptCategoryOption {
  id: string;
  name: string;
  type: string;
  targetBucketType: string;
  preferredBucketCode?: string | null;
  defaultBucketId?: string | null;
}

export interface ReceiptBucketOption {
  id: string;
  name: string;
  code: string;
  percentage: number;
  bucketType: string;
}

export interface ParsedReceiptResult {
  amount: number;
  description: string;
  date: string;
  categoryId: string | null;
  categoryName: string;
  bucketId: string | null;
  bucketName: string | null;
  paymentMethod: "CASH" | "BANK_TRANSFER" | "E_WALLET" | "CREDIT_CARD";
  ocrText: string;
}

function stripAccents(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

/**
 * Extracts plausible VND currency numbers from a single OCR line.
 * Handles formats like: "334,000", "334.000", "334 000", "1.250.000đ", "55,000 VND".
 * Ignores phone numbers (starting with 0), invoice IDs, and bare years like 2022/2026.
 */
function extractVndAmountsFromLine(line: string): number[] {
  const amounts: number[] = [];

  // Match formatted numbers with thousand separators: e.g. 334,000 or 1.250.000 or 28,000
  const formattedRegex = /(?<![0-9])([1-9]\d{0,2}(?:[.,\s]\d{3})+)(?:\s*(?:d|đ|vnd|vnđ))?(?![0-9])/gi;
  let m: RegExpExecArray | null;
  while ((m = formattedRegex.exec(line)) !== null) {
    const val = Number(m[1].replace(/[.,\s]/g, ""));
    if (val >= 1_000 && val <= 500_000_000) {
      amounts.push(val);
    }
  }

  // Also match plain 5-9 digit numbers with optional currency suffix if not phone/date
  if (amounts.length === 0) {
    const plainRegex = /(?<![0-9/:-])([1-9]\d{3,8})(?:\s*(?:d|đ|vnd|vnđ))?(?![0-9/:-])/gi;
    while ((m = plainRegex.exec(line)) !== null) {
      const val = Number(m[1]);
      // Skip years (1990-2099) and tiny integers
      if (val >= 1_000 && val <= 500_000_000 && !(val >= 1990 && val <= 2099)) {
        amounts.push(val);
      }
    }
  }

  return amounts;
}

function extractReceiptDate(text: string): string {
  const today = new Date().toISOString().slice(0, 10);
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = text.match(/\b([0-3]?\d)[/-]([01]?\d)[/-](20\d{2})\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  const ymd = text.match(/\b(20\d{2})[/-]([01]?\d)[/-]([0-3]?\d)\b/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
  }
  return today;
}

function inferReceiptCategoryAndDescription(
  rawText: string,
  categories: ReceiptCategoryOption[],
  fallbackName: string
): { category: ReceiptCategoryOption | undefined; description: string } {
  const norm = stripAccents(rawText);
  const expenseCats = categories.filter((c) => c.type === "EXPENSE");

  const rules: Array<{
    catMatches: string[];
    label: string;
    keywords: string[];
  }> = [
    {
      catMatches: ["cafe", "giai khat"],
      label: "Hóa đơn đồ uống / Cafe",
      keywords: [
        "tra sua",
        "sua tuoi",
        "yaourt",
        "lipton",
        "tra lai",
        "milo",
        "cafe",
        "ca phe",
        "coffee",
        "highlands",
        "phuc long",
        "starbucks",
        "matcha",
        "bac xiu",
        "sinh to",
        "nuoc ep",
      ],
    },
    {
      catMatches: ["an uong"],
      label: "Hóa đơn ăn uống",
      keywords: [
        "pho",
        "bun",
        "com",
        "lau",
        "nuong",
        "nha hang",
        "quan an",
        "winmart",
        "bach hoa",
        "coopmart",
        "sieu thi",
        "pizza",
        "burger",
        "ga ran",
        "banh mi",
      ],
    },
    {
      catMatches: ["di chuyen"],
      label: "Hóa đơn di chuyển / Xăng xe",
      keywords: ["xang", "petrolimex", "grab", "xanh sm", "taxi", "gui xe", "bai xe"],
    },
    {
      catMatches: ["suc khoe"],
      label: "Hóa đơn nhà thuốc / Y tế",
      keywords: ["nha thuoc", "pharmacity", "long chau", "benh vien", "phong kham", "thuoc"],
    },
    {
      catMatches: ["nha o", "hoa don"],
      label: "Hóa đơn điện nước / Tiện ích",
      keywords: ["evn", "tien dien", "tien nuoc", "internet", "fpt", "vnpt", "viettel"],
    },
    {
      catMatches: ["mua sam"],
      label: "Hóa đơn mua sắm",
      keywords: ["uniqlo", "shopee", "lazada", "tiki", "cellphones", "the gioi di dong", "thoi trang"],
    },
  ];

  for (const rule of rules) {
    if (rule.keywords.some((kw) => norm.includes(kw))) {
      const matched = expenseCats.find((c) => {
        const cn = stripAccents(c.name);
        return rule.catMatches.some((m) => cn.includes(m));
      });
      return {
        category: matched ?? expenseCats[0],
        description: rule.label,
      };
    }
  }

  // Try extracting a clean merchant header line
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 4 && !/^\d+$/.test(l) && !stripAccents(l).includes("hoa don"));

  const defaultCat =
    expenseCats.find((c) => stripAccents(c.name).includes("an uong")) ?? expenseCats[0];

  return {
    category: defaultCat,
    description: lines[0] ? `Hóa đơn: ${lines[0].slice(0, 48)}` : fallbackName,
  };
}

/**
 * Pure parser for Vietnamese receipt OCR text.
 * Prioritizes final total lines ("Tổng cộng", "Tổng thanh toán", "Tiền khách trả", "Grand Total")
 * over subtotals ("Tổng thành tiền", "Subtotal") and individual item lines.
 */
export function parseVietnameseReceiptText(
  ocrText: string,
  categories: ReceiptCategoryOption[],
  buckets: ReceiptBucketOption[],
  fallbackName = "Thanh toán hóa đơn"
): ParsedReceiptResult {
  const lines = ocrText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Tier 1: Final total keywords (highest priority)
  const tier1Patterns = [
    /tong\s*cong/i,
    /t[o0]ng\s*c[o0]ng/i,
    /tong\s*thanh\s*toan/i,
    /tong\s*tien\s*thanh\s*toan/i,
    /phai\s*thanh\s*toan/i,
    /so\s*tien\s*thanh\s*toan/i,
    /grand\s*total/i,
    /total\s*amount/i,
    /amount\s*due/i,
  ];

  // Tier 2: Paid / Subtotal / Total fallback keywords
  const tier2Patterns = [
    /tien\s*khach\s*tra/i,
    /khach\s*thanh\s*toan/i,
    /thanh\s*toan/i,
    /tong\s*thanh\s*tien/i,
    /thanh\s*tien/i,
    /\btotal\b/i,
  ];

  let bestAmount = 0;

  const findByPatterns = (patterns: RegExp[]): number => {
    const candidates: number[] = [];
    for (let i = 0; i < lines.length; i++) {
      const normLine = stripAccents(lines[i]);
      if (normLine.includes("tien thua") || normLine.includes("change")) continue;
      if (patterns.some((p) => p.test(normLine))) {
        const sameLineNums = extractVndAmountsFromLine(lines[i]);
        if (sameLineNums.length > 0) {
          candidates.push(sameLineNums[sameLineNums.length - 1]);
        } else if (i + 1 < lines.length) {
          const nextLineNums = extractVndAmountsFromLine(lines[i + 1]);
          if (nextLineNums.length > 0) {
            candidates.push(nextLineNums[nextLineNums.length - 1]);
          }
        }
      }
    }
    return candidates.length > 0 ? Math.max(...candidates) : 0;
  };

  bestAmount = findByPatterns(tier1Patterns);
  if (!bestAmount) {
    bestAmount = findByPatterns(tier2Patterns);
  }

  // Tier 3: Largest realistic formatted VND number across all non-phone lines
  if (!bestAmount) {
    const allAmounts: number[] = [];
    for (const line of lines) {
      const normLine = stripAccents(line);
      if (
        normLine.includes("sdt") ||
        normLine.includes("hotline") ||
        normLine.includes("tel") ||
        normLine.includes("tien thua")
      ) {
        continue;
      }
      allAmounts.push(...extractVndAmountsFromLine(line));
    }
    if (allAmounts.length > 0) {
      bestAmount = Math.max(...allAmounts);
    }
  }

  const { category, description } = inferReceiptCategoryAndDescription(
    ocrText,
    categories,
    fallbackName
  );
  const bucket = resolveBucketForCategory(category, buckets);
  const date = extractReceiptDate(ocrText);

  const normAll = stripAccents(ocrText);
  let paymentMethod: ParsedReceiptResult["paymentMethod"] = "CASH";
  if (normAll.includes("chuyen khoan") || normAll.includes("vietqr") || normAll.includes("napas")) {
    paymentMethod = "BANK_TRANSFER";
  } else if (normAll.includes("momo") || normAll.includes("zalopay") || normAll.includes("vnpay")) {
    paymentMethod = "E_WALLET";
  } else if (
    normAll.includes("visa") ||
    normAll.includes("mastercard") ||
    normAll.includes("the tin dung") ||
    normAll.includes("quet the")
  ) {
    paymentMethod = "CREDIT_CARD";
  }

  return {
    amount: bestAmount,
    description,
    date,
    categoryId: category?.id ?? null,
    categoryName: category?.name ?? "Ăn uống",
    bucketId: bucket?.id ?? null,
    bucketName: bucket?.name ?? "Nhu cầu thiết yếu",
    paymentMethod,
    ocrText,
  };
}

/**
 * Runs real local OCR on an image Buffer using Tesseract.js (Vietnamese + English).
 */
export async function runLocalReceiptOCR(imageBuffer: Buffer): Promise<string> {
  const worker = await createWorker(["vie", "eng"]);
  try {
    const { data } = await worker.recognize(imageBuffer);
    return data.text?.trim() ?? "";
  } finally {
    await worker.terminate();
  }
}
