import { GoogleGenAI } from "@google/genai";
import { formatVND, getVietnamDateString, parseVietnameseAmount } from "./format";
import { parseVietnameseReceiptText, runLocalReceiptOCR } from "./receipt-ocr";
import { decryptSecret } from "./auth";

export interface CategoryOption {
  id: string;
  name: string;
  type: string;
  targetBucketType: string;
  preferredBucketCode?: string | null;
}

export interface BucketOption {
  id: string;
  name: string;
  code: string;
  bucketType: string;
  percentage: number;
  allocatedAmount: number;
  spentAmount: number;
}

export interface ParsedTransactionDraft {
  amount: number;
  type: "INCOME" | "EXPENSE";
  description: string;
  categoryId: string | null;
  categoryName: string;
  bucketId: string | null;
  bucketName: string;
  paymentMethod: "CASH" | "BANK_TRANSFER" | "E_WALLET" | "CREDIT_CARD";
  date: string; // YYYY-MM-DD
}

const INCOME_KEYWORDS = [
  "lương",
  "luong",
  "thưởng",
  "thuong",
  "freelance",
  "nhận tiền",
  "nhan tien",
  "thu nhập",
  "thu nhap",
  "thu về",
  "tiền về",
  "tien ve",
  "bán được",
  "hoa hồng",
  "cổ tức",
  "hoàn tiền",
  "được cho",
  "được tặng",
  "bonus",
  "salary",
];

const EXPENSE_CATEGORY_RULES: Array<{
  categoryKeywords: string[];
  matchCategoryNames: string[];
  fallbackBucketType: string;
}> = [
  {
    categoryKeywords: [
      "tiền nhà",
      "thuê nhà",
      "phòng trọ",
      "tiền điện",
      "tiền nước",
      "điện nước",
      "internet",
      "wifi",
      "chung cư",
      "hóa đơn",
      "tiền mạng",
    ],
    matchCategoryNames: ["Nhà ở & Hóa đơn"],
    fallbackBucketType: "ESSENTIAL",
  },
  {
    categoryKeywords: [
      "xăng",
      "đổ xăng",
      "grab",
      "xanh sm",
      "taxi",
      "gửi xe",
      "vé xe",
      "xe buýt",
      "bảo dưỡng",
      "thay nhớt",
      "đi lại",
    ],
    matchCategoryNames: ["Di chuyển"],
    fallbackBucketType: "ESSENTIAL",
  },
  {
    categoryKeywords: [
      "thuốc",
      "khám",
      "bệnh viện",
      "nha khoa",
      "gym",
      "yoga",
      "vitamin",
      "sức khỏe",
      "bảo hiểm",
    ],
    matchCategoryNames: ["Sức khỏe"],
    fallbackBucketType: "ESSENTIAL",
  },
  {
    categoryKeywords: [
      "cafe",
      "cà phê",
      "trà sữa",
      "highlands",
      "phúc long",
      "starbucks",
      "nhậu",
      "bia",
      "trà chanh",
      "nước ép",
    ],
    matchCategoryNames: ["Cafe & Giải khát", "Ăn uống"],
    fallbackBucketType: "DISCRETIONARY",
  },
  {
    categoryKeywords: [
      "ăn",
      "phở",
      "bún",
      "cơm",
      "bánh",
      "mì",
      "lẩu",
      "nướng",
      "siêu thị",
      "winmart",
      "chợ",
      "thực phẩm",
      "grabfood",
      "shopeefood",
      "bữa trưa",
      "bữa tối",
      "bữa sáng",
      "đồ ăn",
    ],
    matchCategoryNames: ["Ăn uống"],
    fallbackBucketType: "ESSENTIAL",
  },
  {
    categoryKeywords: [
      "học",
      "khóa học",
      "sách",
      "tiếng anh",
      "ielts",
      "học phí",
      "workshop",
      "udemy",
      "coursera",
    ],
    matchCategoryNames: ["Giáo dục & Phát triển"],
    fallbackBucketType: "DISCRETIONARY",
  },
  {
    categoryKeywords: [
      "phim",
      "xem phim",
      "du lịch",
      "khách sạn",
      "vé máy bay",
      "game",
      "netflix",
      "spotify",
      "karaoke",
      "giải trí",
    ],
    matchCategoryNames: ["Giải trí"],
    fallbackBucketType: "DISCRETIONARY",
  },
  {
    categoryKeywords: [
      "từ thiện",
      "quyên góp",
      "mừng cưới",
      "quà",
      "biếu",
      "lì xì",
      "sinh nhật",
    ],
    matchCategoryNames: ["Cho đi & Quà tặng"],
    fallbackBucketType: "GIVE",
  },
  {
    categoryKeywords: [
      "mua",
      "tai nghe",
      "quần áo",
      "áo",
      "giày",
      "shopee",
      "lazada",
      "tiki",
      "điện thoại",
      "laptop",
      "bàn phím",
      "mỹ phẩm",
      "son",
      "đồng hồ",
    ],
    matchCategoryNames: ["Mua sắm & Hưởng thụ"],
    fallbackBucketType: "DISCRETIONARY",
  },
  {
    categoryKeywords: [
      "tiết kiệm",
      "đầu tư",
      "chứng khoán",
      "cổ phiếu",
      "quỹ mở",
      "mua vàng",
      "gửi tiết kiệm",
    ],
    matchCategoryNames: ["Tiết kiệm & Đầu tư"],
    fallbackBucketType: "SAVINGS",
  },
];

const AMOUNT_TOKEN_REGEX =
  /(\d+\s*(?:tr|triệu|trieu|m)\s*\d{1,3}|\d+(?:[.,]\d+)?\s*(?:tr|triệu|trieu|m|tỷ|ty|k|nghìn|nghin|ngàn|ngan|đ|d|vnd|vnđ)|\d{1,3}(?:[.,]\d{3})+)/gi;

function splitVietnameseClauses(input: string): string[] {
  const normalized = input.replace(/\r?\n/g, ",").trim();
  if (!normalized) return [];

  // First split by comma or semicolon
  const coarse = normalized
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const clauses: string[] = [];
  for (const part of coarse) {
    // Further split on " và " / " rồi " / " sau đó " ONLY when both sides contain an amount token
    const subParts = part.split(/\s+(?:và|rồi|sau đó)\s+/i);
    if (subParts.length > 1) {
      const allHaveAmount = subParts.every((sp) => {
        AMOUNT_TOKEN_REGEX.lastIndex = 0;
        return AMOUNT_TOKEN_REGEX.test(sp);
      });
      if (allHaveAmount) {
        clauses.push(...subParts.map((s) => s.trim()).filter(Boolean));
        continue;
      }
    }
    clauses.push(part);
  }
  return clauses;
}

function resolveBucket(
  category: CategoryOption | undefined,
  fallbackType: string,
  buckets: BucketOption[]
): BucketOption | undefined {
  if (buckets.length === 0) return undefined;
  if (category?.preferredBucketCode) {
    const byCode = buckets.find((b) => b.code === category.preferredBucketCode);
    if (byCode) return byCode;
  }
  const desiredType = category?.targetBucketType ?? fallbackType;
  const byType = buckets.find((b) => b.bucketType === desiredType);
  if (byType) return byType;
  return (
    buckets.find((b) => b.bucketType === "DISCRETIONARY") ??
    buckets.find((b) => b.bucketType === "ESSENTIAL") ??
    buckets[0]
  );
}

function detectPaymentMethod(
  text: string
): "CASH" | "BANK_TRANSFER" | "E_WALLET" | "CREDIT_CARD" {
  const lower = text.toLowerCase();
  if (lower.includes("tiền mặt") || lower.includes("tien mat")) return "CASH";
  if (
    lower.includes("momo") ||
    lower.includes("zalopay") ||
    lower.includes("vnpay") ||
    lower.includes("ví")
  ) {
    return "E_WALLET";
  }
  if (
    lower.includes("thẻ tín dụng") ||
    lower.includes("credit") ||
    lower.includes("visa") ||
    lower.includes("mastercard")
  ) {
    return "CREDIT_CARD";
  }
  return "BANK_TRANSFER";
}

function cleanDescription(clause: string, rawAmountToken: string): string {
  const withoutAmount = clause.replace(rawAmountToken, " ").replace(/\s+/g, " ").trim();
  const cleaned = withoutAmount
    .replace(/^(sáng|trưa|chiều|tối|hôm nay|hôm qua|vừa|mới)\s+/i, "")
    .trim();
  if (!cleaned) return clause.trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function parseVietnameseTransactionsLocal(
  input: string,
  categories: CategoryOption[],
  buckets: BucketOption[]
): ParsedTransactionDraft[] {
  const clauses = splitVietnameseClauses(input);
  const todayStr = getVietnamDateString();
  const drafts: ParsedTransactionDraft[] = [];

  for (const clause of clauses) {
    AMOUNT_TOKEN_REGEX.lastIndex = 0;
    const matches = clause.match(AMOUNT_TOKEN_REGEX);
    if (!matches || matches.length === 0) continue;

    // Pick the last amount token in the clause (or largest valid one)
    const rawToken = matches[matches.length - 1];
    const amount = parseVietnameseAmount(rawToken);
    if (!amount || amount <= 0) continue;

    const lower = clause.toLowerCase();
    const isIncome = INCOME_KEYWORDS.some((kw) => lower.includes(kw));

    if (isIncome) {
      const incomeCats = categories.filter((c) => c.type === "INCOME");
      let matchedCat = incomeCats.find((c) => c.name.includes("Thu nhập khác"));
      if (lower.includes("lương") || lower.includes("luong")) {
        matchedCat = incomeCats.find((c) => c.name.includes("Lương")) ?? matchedCat;
      } else if (
        lower.includes("freelance") ||
        lower.includes("thưởng") ||
        lower.includes("thuong") ||
        lower.includes("dự án")
      ) {
        matchedCat =
          incomeCats.find((c) => c.name.includes("Freelance")) ?? matchedCat;
      }

      drafts.push({
        amount,
        type: "INCOME",
        description: cleanDescription(clause, rawToken),
        categoryId: matchedCat?.id ?? null,
        categoryName: matchedCat?.name ?? "Thu nhập khác",
        bucketId: null,
        bucketName: "Phân bổ theo quy tắc",
        paymentMethod: detectPaymentMethod(clause),
        date: todayStr,
      });
      continue;
    }

    // Expense matching
    const expenseCats = categories.filter((c) => c.type === "EXPENSE");
    let matchedCat: CategoryOption | undefined;
    let fallbackType = "DISCRETIONARY";

    for (const rule of EXPENSE_CATEGORY_RULES) {
      if (rule.categoryKeywords.some((kw) => lower.includes(kw))) {
        fallbackType = rule.fallbackBucketType;
        for (const catName of rule.matchCategoryNames) {
          const found = expenseCats.find(
            (c) =>
              c.name.toLowerCase() === catName.toLowerCase() ||
              c.name.toLowerCase().includes(catName.toLowerCase()) ||
              catName.toLowerCase().includes(c.name.toLowerCase())
          );
          if (found) {
            matchedCat = found;
            break;
          }
        }
        if (matchedCat) break;
      }
    }

    if (!matchedCat) {
      matchedCat =
        expenseCats.find((c) => c.name === "Chi tiêu khác") ?? expenseCats[0];
    }

    const bucket = resolveBucket(matchedCat, fallbackType, buckets);

    drafts.push({
      amount,
      type: "EXPENSE",
      description: cleanDescription(clause, rawToken),
      categoryId: matchedCat?.id ?? null,
      categoryName: matchedCat?.name ?? "Chi tiêu khác",
      bucketId: bucket?.id ?? null,
      bucketName: bucket?.name ?? "Mặc định",
      paymentMethod: detectPaymentMethod(clause),
      date: todayStr,
    });
  }

  return drafts;
}

function resolveApiKey(overrideKey?: string | null): string | null {
  const decrypted = decryptSecret(overrideKey);
  const key = (decrypted ?? process.env.GEMINI_API_KEY ?? "").trim();
  return key.length > 10 ? key : null;
}

export async function parseTransactionsWithAI(
  input: string,
  categories: CategoryOption[],
  buckets: BucketOption[],
  apiKey?: string | null
): Promise<{ items: ParsedTransactionDraft[]; mode: "GEMINI" | "LOCAL_FALLBACK" }> {
  const key = resolveApiKey(apiKey);
  if (!key) {
    return {
      items: parseVietnameseTransactionsLocal(input, categories, buckets),
      mode: "LOCAL_FALLBACK",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: key });
    const prompt = `Bạn là trợ lý phân tích câu ghi chép thu chi tiếng Việt.
Phân tích câu sau thành mảng JSON các giao dịch: "${input}"

Danh sách danh mục hiện có:
${JSON.stringify(categories.map((c) => ({ id: c.id, name: c.name, type: c.type })))}

Danh sách hũ tài chính hiện có:
${JSON.stringify(buckets.map((b) => ({ id: b.id, name: b.name, code: b.code, bucketType: b.bucketType })))}

Quy tắc:
- Hiểu tiếng Việt tự nhiên: 50k = 50000, 1.5tr = 1500000, 2m = 2000000.
- Trả về JSON array với cấu trúc mỗi phần tử:
  { "amount": number, "type": "INCOME" | "EXPENSE", "description": string, "categoryId": string, "bucketId": string | null, "paymentMethod": "CASH" | "BANK_TRANSFER" | "E_WALLET" | "CREDIT_CARD" }
- Nếu type là "INCOME" thì bucketId = null. Nếu "EXPENSE" thì chọn bucketId phù hợp nhất.
- Chỉ trả về JSON hợp lệ.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });

    const rawText = response.text?.trim() ?? "[]";
    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error("Empty Gemini parse");
    }

    const todayStr = getVietnamDateString();
    const items: ParsedTransactionDraft[] = parsed
      .filter((x) => Number(x.amount) > 0)
      .map((x) => {
        const cat = categories.find((c) => c.id === x.categoryId);
        const bucket = buckets.find((b) => b.id === x.bucketId);
        const txType = x.type === "INCOME" ? "INCOME" : "EXPENSE";
        return {
          amount: Math.round(Number(x.amount)),
          type: txType,
          description: String(x.description || "Giao dịch").trim(),
          categoryId: cat?.id ?? null,
          categoryName:
            cat?.name ?? (txType === "INCOME" ? "Thu nhập khác" : "Chi tiêu khác"),
          bucketId: txType === "INCOME" ? null : bucket?.id ?? buckets[0]?.id ?? null,
          bucketName:
            txType === "INCOME"
              ? "Phân bổ theo quy tắc"
              : bucket?.name ?? buckets[0]?.name ?? "Mặc định",
          paymentMethod: (["CASH", "BANK_TRANSFER", "E_WALLET", "CREDIT_CARD"].includes(
            x.paymentMethod
          )
            ? x.paymentMethod
            : "BANK_TRANSFER") as ParsedTransactionDraft["paymentMethod"],
          date: todayStr,
        };
      });

    if (items.length === 0) {
      throw new Error("No valid items from Gemini");
    }
    return { items, mode: "GEMINI" };
  } catch {
    return {
      items: parseVietnameseTransactionsLocal(input, categories, buckets),
      mode: "LOCAL_FALLBACK",
    };
  }
}

export async function scanReceiptWithAI(
  imageBase64: string,
  mimeType: string,
  fileName: string,
  categories: CategoryOption[],
  buckets: BucketOption[],
  apiKey?: string | null
): Promise<{
  item: ParsedTransactionDraft;
  mode: "GEMINI" | "LOCAL_OCR" | "LOCAL_FALLBACK";
  confidenceNote: string;
  ocrText?: string;
}> {
  const key = resolveApiKey(apiKey);
  const todayStr = getVietnamDateString();

  if (key && imageBase64) {
    try {
      const ai = new GoogleGenAI({ apiKey: key });
      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          {
            inlineData: {
              mimeType: mimeType || "image/jpeg",
              data: cleanBase64,
            },
          },
          {
            text: `Đọc hóa đơn hoặc biên lai chuyển khoản Việt Nam này và trả về JSON object duy nhất:
{ "amount": number (lấy số tiền Tổng cộng / Tổng thanh toán cuối cùng), "merchant": string, "description": string, "date": "YYYY-MM-DD", "categoryId": string, "bucketId": string, "paymentMethod": "CASH" | "BANK_TRANSFER" | "E_WALLET" | "CREDIT_CARD" }
Danh mục: ${JSON.stringify(categories.filter((c) => c.type === "EXPENSE").map((c) => ({ id: c.id, name: c.name })))}
Hũ tài chính: ${JSON.stringify(buckets.map((b) => ({ id: b.id, name: b.name })))}`,
          },
        ],
        config: { responseMimeType: "application/json" },
      });

      const data = JSON.parse(response.text?.trim() ?? "{}");
      if (Number(data.amount) > 0) {
        const cat = categories.find((c) => c.id === data.categoryId);
        const bucket = buckets.find((b) => b.id === data.bucketId);
        return {
          mode: "GEMINI",
          confidenceNote: "Đã trích xuất tự động từ ảnh hóa đơn qua Gemini 2.5 Flash Vision.",
          item: {
            amount: Math.round(Number(data.amount)),
            type: "EXPENSE",
            description: String(
              data.description || data.merchant || "Chi tiêu từ hóa đơn"
            ),
            categoryId: cat?.id ?? null,
            categoryName: cat?.name ?? "Ăn uống",
            bucketId: bucket?.id ?? buckets[0]?.id ?? null,
            bucketName: bucket?.name ?? buckets[0]?.name ?? "Mặc định",
            paymentMethod: data.paymentMethod || "BANK_TRANSFER",
            date: data.date || todayStr,
          },
        };
      }
    } catch {
      // Fall through to real local Tesseract OCR
    }
  }

  // Real local OCR with Tesseract.js (Vietnamese + English) — works offline with no API Key!
  if (imageBase64) {
    try {
      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");
      const imgBuffer = Buffer.from(cleanBase64, "base64");
      const ocrText = await runLocalReceiptOCR(imgBuffer);
      if (ocrText.length > 0) {
        const parsed = parseVietnameseReceiptText(
          ocrText,
          categories,
          buckets,
          "Thanh toán hóa đơn"
        );
        if (parsed.amount > 0) {
          return {
            mode: "LOCAL_OCR",
            confidenceNote:
              "Đã quét trực tiếp chữ & tổng tiền từ ảnh hóa đơn bằng Local Tesseract OCR (Tiếng Việt + Anh). Vui lòng đối chiếu nhanh trước khi lưu.",
            ocrText: parsed.ocrText,
            item: {
              amount: parsed.amount,
              type: "EXPENSE",
              description: parsed.description,
              categoryId: parsed.categoryId,
              categoryName: parsed.categoryName,
              bucketId: parsed.bucketId,
              bucketName: parsed.bucketName ?? "Mặc định",
              paymentMethod: parsed.paymentMethod,
              date: parsed.date,
            },
          };
        }
      }
    } catch (ocrErr) {
      console.error("Local Tesseract OCR fallback error:", ocrErr);
    }
  }

  // Final fallback if image had no readable text
  const cleanName = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
  const defaultCat =
    categories.find((c) => c.name === "Ăn uống") ??
    categories.find((c) => c.type === "EXPENSE");
  const defaultBucket = resolveBucket(defaultCat, "ESSENTIAL", buckets);

  return {
    mode: "LOCAL_FALLBACK",
    confidenceNote:
      "Ảnh hơi mờ nên OCR chưa đọc rõ tổng tiền. Vui lòng nhập số tiền chính xác từ hóa đơn trước khi lưu.",
    item: {
      amount: 0,
      type: "EXPENSE",
      description: cleanName ? `Hóa đơn: ${cleanName.slice(0, 40)}` : "Thanh toán hóa đơn",
      categoryId: defaultCat?.id ?? null,
      categoryName: defaultCat?.name ?? "Ăn uống",
      bucketId: defaultBucket?.id ?? null,
      bucketName: defaultBucket?.name ?? "Thiết yếu",
      paymentMethod: "CASH",
      date: todayStr,
    },
  };
}

export interface AdvisorFinancialContext {
  monthKey: string;
  userName: string;
  activeMethodName: string;
  totalIncome: number;
  totalExpense: number;
  netSavings: number;
  actualSavingsRate: number;
  targetSavingsPercent: number;
  savingsGap: number;
  dailyCutNeeded: number;
  dailySafeToSpend: number;
  remainingDays: number;
  healthScore: {
    totalScore: number;
    grade: string;
    optimizationSuggestion: string | null;
  };
  buckets: Array<{
    name: string;
    percentage: number;
    bucketType: string;
    allocatedAmount: number;
    spentAmount: number;
  }>;
  topCategories: Array<{ name: string; total: number }>;
  alerts: Array<{ severity: string; title: string; message: string }>;
}

export interface ChatHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export async function adviseWithAI(
  question: string,
  ctx: AdvisorFinancialContext,
  apiKey?: string | null,
  history: ChatHistoryTurn[] = []
): Promise<{ reply: string; mode: "GEMINI" | "LOCAL_FALLBACK" }> {
  const key = resolveApiKey(apiKey);
  if (key) {
    try {
      const ai = new GoogleGenAI({ apiKey: key });
      const systemInstruction = `Bạn là Cố vấn Tài chính Cá nhân FinWise AI cho người dùng Việt Nam.
Dựa trên dữ liệu tài chính thực tế tháng ${ctx.monthKey} dưới đây, hãy trả lời ngắn gọn, súc tích, có số liệu cụ thể bằng VNĐ và đề xuất hành động thực tế. Giữ mạch hội thoại tự nhiên với các câu hỏi trước đó nếu có:
${JSON.stringify(ctx, null, 2)}`;

      const recentTurns = history
        .slice(-10)
        .filter((m) => m.content?.trim())
        .map((m) => ({
          role: m.role === "assistant" ? ("model" as const) : ("user" as const),
          parts: [{ text: m.content.trim() }],
        }));

      const contents = [
        ...recentTurns,
        { role: "user" as const, parts: [{ text: question }] },
      ];

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents,
        config: { systemInstruction },
      });

      const text = response.text?.trim();
      if (text) {
        return { reply: text, mode: "GEMINI" };
      }
    } catch {
      // Fall back to deterministic quantitative advisor
    }
  }

  return {
    reply: buildQuantitativeAdvice(question, ctx),
    mode: "LOCAL_FALLBACK",
  };
}

function buildQuantitativeAdvice(
  question: string,
  ctx: AdvisorFinancialContext
): string {
  const q = question.toLowerCase();
  const topCat = ctx.topCategories[0];
  const overBuckets = ctx.buckets.filter(
    (b) => b.allocatedAmount > 0 && b.spentAmount > b.allocatedAmount
  );

  // Check if user asks about buying an item (e.g. "mua món đồ 10 triệu")
  const amountMatches = question.match(AMOUNT_TOKEN_REGEX);
  if (q.includes("mua") && amountMatches && amountMatches.length > 0) {
    const goalAmount = parseVietnameseAmount(amountMatches[0]) ?? 10_000_000;
    const monthlySavePotential = Math.max(
      1_000_000,
      Math.round((ctx.totalIncome * ctx.targetSavingsPercent) / 100)
    );
    const wantsPoolMonthly = Math.max(
      500_000,
      Math.round(
        (ctx.buckets.find((b) => b.bucketType === "DISCRETIONARY")?.allocatedAmount ??
          ctx.totalIncome * 0.2) * 0.4
      )
    );
    const monthsNeeded = Math.ceil(goalAmount / wantsPoolMonthly);
    return `📊 **Kế hoạch tích lũy mua sắm ${formatVND(goalAmount)} (không ảnh hưởng quỹ Tiết kiệm):**\n\n- Hiện tại bạn đang có thu nhập tháng **${formatVND(ctx.totalIncome)}** và cần giữ cứng **${formatVND(monthlySavePotential)}/tháng** (${ctx.targetSavingsPercent}%) cho mục tiêu tiết kiệm.\n- Nếu trích **40%** quỹ Mong muốn/Hưởng thụ (tương đương **${formatVND(wantsPoolMonthly)}/tháng**) vào mục tiêu mua sắm này, bạn sẽ đủ tiền sau khoảng **${monthsNeeded} tháng** mà không phạm vào tiền tiết kiệm dài hạn.\n- Mẹo nhanh: Nếu cắt giảm bớt 1-2 khoản chi giải trí/cafe không cần thiết (~${formatVND(Math.round(wantsPoolMonthly * 0.5))}/tháng), thời gian rút ngắn còn **${Math.max(1, Math.ceil(goalAmount / (wantsPoolMonthly * 1.5)))} tháng**.`;
  }

  if (q.includes("lãng phí") || q.includes("tiêu nhiều") || q.includes("ở đâu")) {
    const lines = [
      `🔍 **Phân tích điểm rò rỉ chi tiêu tháng ${ctx.monthKey}:**`,
      `- **Tổng chi tiêu:** ${formatVND(ctx.totalExpense)} / Thu nhập ${formatVND(ctx.totalIncome)} (Điểm sức khỏe tài chính: **${ctx.healthScore.totalScore}/100 - ${ctx.healthScore.grade}**).`,
    ];
    if (topCat) {
      lines.push(
        `- **Danh mục tốn nhiều nhất:** *${topCat.name}* chiếm **${formatVND(topCat.total)}** (${ctx.totalExpense > 0 ? Math.round((topCat.total / ctx.totalExpense) * 100) : 0}% tổng chi).`
      );
    }
    if (overBuckets.length > 0) {
      for (const b of overBuckets) {
        lines.push(
          `- **Hũ vượt hạn mức:** *${b.name}* đã chi **${formatVND(b.spentAmount)}** / ngân sách **${formatVND(b.allocatedAmount)}** (Vượt **${formatVND(b.spentAmount - b.allocatedAmount)}**).`
        );
      }
    }
    if (ctx.savingsGap > 0) {
      lines.push(
        `- **Khuyến nghị hành động:** Cần giảm khoảng **${formatVND(ctx.dailyCutNeeded)}/ngày** trong ${ctx.remainingDays} ngày còn lại để bù khoản thiếu hụt tiết kiệm **${formatVND(ctx.savingsGap)}**.`
      );
    }
    return lines.join("\n");
  }

  if (q.includes("phương pháp") || q.includes("chia tiền") || q.includes("hợp")) {
    const essentialSpent = ctx.buckets
      .filter((b) => b.bucketType === "ESSENTIAL")
      .reduce((s, b) => s + b.spentAmount, 0);
    const essentialRatio =
      ctx.totalIncome > 0 ? Math.round((essentialSpent / ctx.totalIncome) * 100) : 50;

    return `⚖️ **Đánh giá phương pháp phân bổ phù hợp cho bạn:**\n\n- Phương pháp hiện tại: **${ctx.activeMethodName}**.\n- Chi tiêu Thiết yếu thực tế đang chiếm **${essentialRatio}%** thu nhập (**${formatVND(essentialSpent)}**).\n- ${
      essentialRatio > 58
        ? `Vì chi phí thiết yếu vượt 55%, quy tắc **50/30/20** hơi chật. Bạn nên chuyển sang **Tùy chỉnh (${Math.min(70, essentialRatio)}/${Math.max(10, 80 - essentialRatio)}/20)** để vừa bám sát thực tế vừa giữ được 20% tiết kiệm.`
        : overBuckets.length > 0
          ? `Nhóm Hưởng thụ của bạn dễ bị vung tay quá trán. Phương pháp **Trả cho mình trước (25/75)** sẽ hiệu quả nhất vì trích cứng 25% tiết kiệm ngay đầu tháng.`
          : `Cơ cấu hiện tại khá cân đối! Bạn có thể thử **6 Chiếc Lọ (6 Jars)** để tách riêng quỹ Giáo dục (10%) và Tự do tài chính (10%).`
    }`;
  }

  if (q.includes("cắt giảm") || q.includes("kế hoạch") || q.includes("còn lại")) {
    return `🛡️ **Kế hoạch cân bằng chi tiêu cho ${ctx.remainingDays} ngày còn lại:**\n\n- **Hạn mức an toàn chung:** Tối đa **${formatVND(ctx.dailySafeToSpend)}/ngày**.\n- **Tỷ lệ tiết kiệm hiện tại:** **${ctx.actualSavingsRate}%** (Mục tiêu: **${ctx.targetSavingsPercent}%**).\n${
      ctx.savingsGap > 0
        ? `- **Mục tiêu bù đắp:** Thiếu **${formatVND(ctx.savingsGap)}**, tương đương cần tiết chế **${formatVND(ctx.dailyCutNeeded)}/ngày** ở nhóm Cafe, Mua sắm & Giải trí.`
        : "- Bạn đang đi đúng hướng để đạt mục tiêu tiết kiệm tháng này!"
    }\n- **3 bước áp dụng ngay:**\n  1. Tạm khóa các khoản mua sắm online không khẩn cấp trong 7 ngày.\n  2. Chuyển sang nấu ăn / mang cơm trưa 3 buổi/tuần để tiết kiệm ~150.000 ₫/tuần.\n  3. Bật thông báo ngưỡng 80% ở hũ Hưởng thụ.`;
  }

  // General summary response
  return `💡 **Tóm tắt Sức khỏe Tài chính tháng ${ctx.monthKey} (${ctx.healthScore.totalScore}/100 — ${ctx.healthScore.grade}):**\n\n- **Thu nhập:** ${formatVND(ctx.totalIncome)} | **Chi tiêu:** ${formatVND(ctx.totalExpense)} | **Tiết kiệm ròng:** ${formatVND(ctx.netSavings)} (**${ctx.actualSavingsRate}%**).\n- **Hạn mức an toàn còn lại:** **${formatVND(ctx.dailySafeToSpend)}/ngày** (trong ${ctx.remainingDays} ngày tới).\n${
    ctx.alerts.length > 0
      ? `- **Cảnh báo cần chú ý (${ctx.alerts.length}):** ${ctx.alerts[0].title} — ${ctx.alerts[0].message}`
      : "- Chưa phát hiện cảnh báo rủi ro nào trong tháng này."
  }${
    ctx.healthScore.optimizationSuggestion
      ? `\n\n✨ **Gợi ý tối ưu:** ${ctx.healthScore.optimizationSuggestion}`
      : ""
  }`;
}
