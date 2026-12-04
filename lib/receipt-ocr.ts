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

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWholePhrase(normalizedText: string, phrase: string): boolean {
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(phrase)}(?:$|[^a-z0-9])`, "i");
  return re.test(normalizedText);
}

/**
 * Lines that contain metadata/non-total numbers (phone, tax ID, invoice code,
 * loyalty accumulated spend, address, URL, change given back, table headers).
 */
function isIgnoredAmountLine(normLine: string, prevNormLine?: string): boolean {
  const ignoredPhrases = [
    "sdt",
    "so dt",
    "dien thoai",
    "hotline",
    "tel",
    "fax",
    "mst",
    "ma so thue",
    "so hoa don",
    "ma hoa don",
    "so hd",
    "ma hd",
    "so phieu",
    "ma don",
    "doanh so",
    "tich luy",
    "diem thuong",
    "tien thua",
    "tra lai",
    "change",
    "dia chi",
    "facebook",
    "http",
    "www.",
    ".com",
    ".vn",
  ];
  if (ignoredPhrases.some((kw) => normLine.includes(kw))) {
    return true;
  }

  // Table column header line (e.g. "Đơn giá SL Chiết khấu Thành tiền")
  if (
    (normLine.includes("don gia") || normLine.includes("so luong") || /\bsl\b/.test(normLine)) &&
    (normLine.includes("thanh tien") || normLine.includes("chiet khau"))
  ) {
    return true;
  }

  // Standalone bare 7-12 digit invoice/order code right after "HOA DON..."
  if (
    /^\d{6,12}$/.test(normLine.trim()) &&
    prevNormLine &&
    (prevNormLine.includes("hoa don") ||
      prevNormLine.includes("hoa bon") ||
      prevNormLine.includes("hoa pon") ||
      prevNormLine.includes("ban hang") ||
      prevNormLine.includes("thanh toan") ||
      prevNormLine.includes("phieu"))
  ) {
    return true;
  }

  return false;
}

/**
 * Extracts plausible VND currency numbers from a single OCR line.
 * Strict mode (default) accepts formatted thousand-separated numbers ("1.447.000", "334,000")
 * or numbers with explicit currency suffixes ("50k", "150000đ"), avoiding bare invoice IDs
 * like "230232362" or phone numbers.
 */
function extractVndAmountsFromLine(line: string, allowPlainMultipleOf500 = false): number[] {
  const amounts: number[] = [];

  // Strip percentage expressions like "6%" or "10%" so they never interfere
  const cleaned = line.replace(/\b\d{1,3}\s*%/g, " ");

  // 1. Formatted numbers with thousand separators: e.g. 1.447.000, 334,000, 1 500 000
  const formattedRegex =
    /(?<![0-9])([1-9]\d{0,2}(?:[.,]\d{3})+)(?:\s*(?:d|đ|vnd|vnđ))?(?![0-9])/gi;
  let m: RegExpExecArray | null;
  while ((m = formattedRegex.exec(cleaned)) !== null) {
    const val = Number(m[1].replace(/[.,\s]/g, ""));
    if (val >= 1_000 && val <= 200_000_000) {
      amounts.push(val);
    }
  }

  // 2. Plain numbers with explicit currency unit (e.g. "150000đ", "55000 VND", "50k")
  if (amounts.length === 0) {
    const suffixedRegex =
      /(?<![0-9/:-])([1-9]\d{1,7})\s*(k|d|đ|vnd|vnđ)(?![a-z0-9])/gi;
    while ((m = suffixedRegex.exec(cleaned)) !== null) {
      const base = Number(m[1]);
      const unit = m[2].toLowerCase();
      const val = unit === "k" ? base * 1_000 : base;
      if (val >= 1_000 && val <= 200_000_000) {
        amounts.push(val);
      }
    }
  }

  // 3. Optional fallback for unformatted VND totals (must be multiple of 500, <= 50M, not a year or phone)
  if (amounts.length === 0 && allowPlainMultipleOf500) {
    const plainRegex = /(?<![0-9/:-])([1-9]\d{3,7})(?![0-9/:-])/g;
    while ((m = plainRegex.exec(cleaned)) !== null) {
      const val = Number(m[1]);
      if (
        val >= 1_000 &&
        val <= 50_000_000 &&
        val % 500 === 0 &&
        !(val >= 1990 && val <= 2099)
      ) {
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
  // Remove URLs/emails/domains BEFORE keyword matching so ".com" never triggers "cơm" (com)!
  const textWithoutUrls = rawText
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/(?:www\.|facebook\.com|fb\.com|instagram\.com|tiktok\.com|shopee\.vn)\S*/gi, " ")
    .replace(/\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi, " ")
    .replace(/\b[a-z0-9-]+\.(?:com|vn|net|org|io)\b\S*/gi, " ");

  const norm = stripAccents(textWithoutUrls);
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
      catMatches: ["mua sam", "huong thu"],
      label: "Hóa đơn mua sắm",
      keywords: [
        "vay",
        "quan tay",
        "quan jean",
        "quan au",
        "quan short",
        "ao so mi",
        "ao thun",
        "ao phong",
        "ao khoac",
        "quan ao",
        "giay",
        "dep",
        "tui xach",
        "thoi trang",
        "uniqlo",
        "zara",
        "h&m",
        "shopee",
        "lazada",
        "tiki",
        "cellphones",
        "the gioi di dong",
        "my pham",
        "spa",
      ],
    },
    {
      catMatches: ["an uong"],
      label: "Hóa đơn ăn uống",
      keywords: [
        "pho",
        "bun bo",
        "bun cha",
        "bun rieu",
        "com tam",
        "com ga",
        "com rang",
        "com suon",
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
  ];

  for (const rule of rules) {
    if (rule.keywords.some((kw) => hasWholePhrase(norm, kw))) {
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
    .filter(
      (l) =>
        l.length >= 4 &&
        !/^\d+$/.test(l) &&
        !stripAccents(l).includes("hoa don") &&
        !stripAccents(l).includes("facebook") &&
        !stripAccents(l).includes("www.")
    );

  const defaultCat =
    expenseCats.find((c) => stripAccents(c.name).includes("chi tieu khac")) ??
    expenseCats.find((c) => stripAccents(c.name).includes("mua sam")) ??
    expenseCats[0];

  return {
    category: defaultCat,
    description: lines[0] ? `Hóa đơn: ${lines[0].slice(0, 48)}` : fallbackName,
  };
}

/**
 * Pure parser for Vietnamese receipt OCR text.
 * Prioritizes final total lines ("Tổng cộng", "Tổng thanh toán", "Tiền khách trả", "Grand Total")
 * over subtotals ("Tổng tiền hàng", "Tổng thành tiền"), discounts, loyalty totals ("Doanh số tích lũy"),
 * and bare invoice IDs.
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
  const normLines = lines.map((l) => stripAccents(l));

  // Tier 1: Final total keywords (highest priority, including OCR-noisy "Tong c..." near bottom)
  const tier1Patterns = [
    /tong\s*cong/i,
    /t[o0]ng\s*c[o0]ng/i,
    /tong\s*thanh\s*toan/i,
    /tong\s*tien\s*thanh\s*toan/i,
    /phai\s*thanh\s*toan/i,
    /khach\s*phai\s*tra/i,
    /so\s*tien\s*thanh\s*toan/i,
    /grand\s*total/i,
    /total\s*amount/i,
    /amount\s*due/i,
  ];

  // Tier 1b: Fuzzy OCR final-total line in the bottom half (e.g. "Tong orl :", "Tong cng :")
  const isFuzzyFinalTotalLine = (normLine: string, idx: number): boolean => {
    if (idx < Math.floor(lines.length * 0.45)) return false;
    if (
      normLine.includes("tong tien hang") ||
      normLine.includes("tong thanh tien") ||
      normLine.includes("tong sl") ||
      normLine.includes("tong so luong")
    ) {
      return false;
    }
    return /\bt[o0]ng\s+[a-z0-9]{2,6}\s*[:.]/i.test(normLine);
  };

  // Tier 2: Paid / Subtotal / Total fallback keywords
  const tier2Patterns = [
    /tien\s*khach\s*tra/i,
    /khach\s*thanh\s*toan/i,
    /thanh\s*toan/i,
    /tong\s*tien\s*hang/i,
    /tong\s*thanh\s*tien/i,
    /\btotal\b/i,
  ];

  let bestAmount = 0;

  const findTotalNearMatch = (matcher: (normLine: string, idx: number) => boolean): number => {
    const candidates: Array<{ value: number; lineIdx: number; hasDiscount: boolean }> = [];

    for (let i = 0; i < lines.length; i++) {
      const normLine = normLines[i];
      if (isIgnoredAmountLine(normLine, normLines[i - 1])) continue;
      if (!matcher(normLine, i)) continue;

      const lineHasPercentOrDiscount =
        /%/.test(lines[i]) || normLine.includes("chiet khau") || normLine.includes("giam gia");

      // Prefer numbers on the same line (unless this line got merged with a discount "% - 100.000")
      const sameLineNums = extractVndAmountsFromLine(lines[i], true);
      if (sameLineNums.length > 0 && !lineHasPercentOrDiscount) {
        candidates.push({
          value: sameLineNums[sameLineNums.length - 1],
          lineIdx: i,
          hasDiscount: false,
        });
        continue;
      }

      // Look ahead up to 2 lines (handles wrapped / curved POS receipt lines where amount drops below label)
      let foundAhead = false;
      for (let offset = 1; offset <= 2 && i + offset < lines.length; offset++) {
        const nextIdx = i + offset;
        const nextNorm = normLines[nextIdx];
        if (isIgnoredAmountLine(nextNorm, normLines[nextIdx - 1])) continue;
        if (nextNorm.includes("chiet khau") || nextNorm.includes("giam gia")) continue;

        const nextNums = extractVndAmountsFromLine(lines[nextIdx], true);
        if (nextNums.length > 0) {
          candidates.push({
            value: nextNums[nextNums.length - 1],
            lineIdx: nextIdx,
            hasDiscount: false,
          });
          foundAhead = true;
          break;
        }
      }

      // If nothing found ahead and same line had a number despite %, keep as low-priority fallback
      if (!foundAhead && sameLineNums.length > 0) {
        candidates.push({
          value: sameLineNums[sameLineNums.length - 1],
          lineIdx: i,
          hasDiscount: true,
        });
      }
    }

    if (candidates.length === 0) return 0;
    const clean = candidates.filter((c) => !c.hasDiscount);
    const pool = clean.length > 0 ? clean : candidates;
    // Pick the LAST matching final total near the bottom of the receipt
    return pool[pool.length - 1].value;
  };

  // 1. Exact Tier 1 ("Tổng cộng", "Tổng thanh toán", ...)
  bestAmount = findTotalNearMatch((nl) => tier1Patterns.some((p) => p.test(nl)));

  // 2. Fuzzy Tier 1 in bottom half ("Tong orl :", "Tong cng :")
  if (!bestAmount) {
    bestAmount = findTotalNearMatch((nl, idx) => isFuzzyFinalTotalLine(nl, idx));
  }

  // 3. Tier 2 ("Tiền khách trả", "Tổng tiền hàng", ...)
  if (!bestAmount) {
    bestAmount = findTotalNearMatch((nl) => tier2Patterns.some((p) => p.test(nl)));
  }

  // 4. Tier 3: Bottom-of-receipt formatted VND amounts (strictly formatted, ignoring IDs & loyalty totals)
  if (!bestAmount) {
    const bottomStart = Math.floor(lines.length * 0.55);
    const bottomAmounts: number[] = [];
    const allAmounts: number[] = [];

    for (let i = 0; i < lines.length; i++) {
      const nl = normLines[i];
      if (isIgnoredAmountLine(nl, normLines[i - 1])) continue;
      if (nl.includes("chiet khau") || nl.includes("giam gia")) continue;

      const nums = extractVndAmountsFromLine(lines[i], false);
      if (nums.length > 0) {
        allAmounts.push(...nums);
        if (i >= bottomStart) {
          bottomAmounts.push(...nums);
        }
      }
    }

    if (bottomAmounts.length > 0) {
      bestAmount = Math.max(...bottomAmounts);
    } else if (allAmounts.length > 0) {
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
    categoryName: category?.name ?? "Mua sắm",
    bucketId: bucket?.id ?? null,
    bucketName: bucket?.name ?? "Mong muốn & Hưởng thụ",
    paymentMethod,
    ocrText,
  };
}

/**
 * Runs real local OCR on an image Buffer using Tesseract.js (Vietnamese + English).
 */
export async function runLocalReceiptOCR(imageBuffer: Buffer): Promise<string> {
  const worker = await createWorker(
    ["vie", "eng"],
    undefined,
    process.env.VERCEL ? { cachePath: "/tmp" } : undefined
  );
  try {
    const { data } = await worker.recognize(imageBuffer);
    return data.text?.trim() ?? "";
  } finally {
    await worker.terminate();
  }
}
