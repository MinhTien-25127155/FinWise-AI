import * as XLSX from "xlsx";
import { parseVietnameseTransactionsLocal, type BucketOption, type CategoryOption } from "./ai-service";
import { getVietnamDateString } from "./format";

export interface ImportedRowDraft {
  rowIndex: number;
  date: string;
  description: string;
  amount: number;
  type: "INCOME" | "EXPENSE";
  categoryId: string | null;
  categoryName: string;
  bucketId: string | null;
  bucketName: string | null;
  paymentMethod: "CASH" | "BANK_TRANSFER" | "E_WALLET" | "CREDIT_CARD";
  isSubscriptionLeak: boolean;
  leakReason?: string;
  isDuplicate?: boolean;
}

export interface StatementImportPreview {
  rows: ImportedRowDraft[];
  subscriptionLeaks: ImportedRowDraft[];
  duplicateCount?: number;
  totalIncome: number;
  totalExpense: number;
}

const SUBSCRIPTION_KEYWORDS = [
  "netflix",
  "spotify",
  "youtube",
  "icloud",
  "apple.com",
  "google one",
  "chatgpt",
  "openai",
  "claude",
  "canva",
  "adobe",
  "gym",
  "california fitness",
  "fpt play",
  "vieon",
  "k+",
  "amazon prime",
  "dropbox",
  "notion",
  "microsoft 365",
];

function normalizeHeader(h: string): string {
  return h
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase()
    .trim();
}

function parseCellNumber(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  const s = String(val ?? "").trim();
  if (!s) return 0;
  // Remove currency text & spaces
  const cleaned = s.replace(/[^\d.,-]/g, "");
  if (!cleaned) return 0;
  // Handle Vietnamese thousand separator dots or commas
  if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(cleaned)) {
    return Number(cleaned.replace(/\./g, "").replace(",", "."));
  }
  if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(cleaned)) {
    return Number(cleaned.replace(/,/g, ""));
  }
  return Number(cleaned.replace(",", ".")) || 0;
}

function parseCellDate(val: unknown): string {
  const today = getVietnamDateString();
  if (typeof val === "number" && val > 25000 && val < 60000) {
    // Excel serial date
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(val ?? "").trim();
  const dmy = s.match(/(\d{1,2})[/-](\d{1,2})[/-](20\d{2})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const ymd = s.match(/(20\d{2})[/-](\d{1,2})[/-](\d{1,2})/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
  }
  return today;
}

export function parseBankStatementBuffer(
  buffer: Buffer,
  fileName: string,
  categories: CategoryOption[],
  buckets: BucketOption[]
): StatementImportPreview {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
    defval: "",
  });

  const isMomoFile = fileName.toLowerCase().includes("momo");
  const rows: ImportedRowDraft[] = [];
  const recurringAmountCounter = new Map<string, number>();

  rawRows.forEach((raw, idx) => {
    const entries = Object.entries(raw);
    let dateVal: unknown = "";
    let descVal = "";
    let debitVal = 0;
    let creditVal = 0;
    let singleAmountVal = 0;
    let explicitType = "";

    for (const [k, v] of entries) {
      const h = normalizeHeader(k);
      if (h.includes("ngay") || h.includes("date") || h.includes("thoi gian")) {
        if (!dateVal) dateVal = v;
      } else if (
        h.includes("mo ta") ||
        h.includes("noi dung") ||
        h.includes("dien giai") ||
        h.includes("description") ||
        h.includes("merchant") ||
        h.includes("ghi chu")
      ) {
        if (String(v).trim()) {
          descVal = descVal ? `${descVal} - ${String(v).trim()}` : String(v).trim();
        }
      } else if (
        h.includes("ghi no") ||
        h.includes("phat sinh no") ||
        h.includes("rut") ||
        h.includes("chi") ||
        h.includes("debit")
      ) {
        debitVal = Math.abs(parseCellNumber(v));
      } else if (
        h.includes("ghi co") ||
        h.includes("phat sinh co") ||
        h.includes("nap") ||
        h.includes("thu") ||
        h.includes("credit")
      ) {
        creditVal = Math.abs(parseCellNumber(v));
      } else if (h.includes("so tien") || h.includes("amount") || h.includes("gia tri")) {
        singleAmountVal = parseCellNumber(v);
      } else if (h.includes("loai") || h.includes("type")) {
        explicitType = normalizeHeader(String(v));
      }
    }

    let type: "INCOME" | "EXPENSE" = "EXPENSE";
    let amount = 0;

    if (creditVal > 0 && debitVal === 0) {
      type = "INCOME";
      amount = Math.round(creditVal);
    } else if (debitVal > 0) {
      type = "EXPENSE";
      amount = Math.round(debitVal);
    } else if (singleAmountVal !== 0) {
      if (singleAmountVal > 0 && (explicitType.includes("thu") || explicitType.includes("income") || explicitType.includes("nhan"))) {
        type = "INCOME";
      } else if (singleAmountVal < 0) {
        type = "EXPENSE";
      } else if (explicitType.includes("chi") || explicitType.includes("expense")) {
        type = "EXPENSE";
      } else {
        // Default single positive number: infer from Vietnamese text
        type = /luong|thuong|freelance|nhan tien|hoan tien/i.test(normalizeHeader(descVal))
          ? "INCOME"
          : "EXPENSE";
      }
      amount = Math.round(Math.abs(singleAmountVal));
    }

    if (amount <= 0) return;

    const description = descVal || "Giao dịch sao kê";
    const parsedHint = parseVietnameseTransactionsLocal(
      `${description} ${amount}đ`,
      categories,
      buckets
    )[0];

    const finalType = type;
    const catPool = categories.filter((c) => c.type === finalType);
    const matchedCat =
      (parsedHint && parsedHint.type === finalType
        ? catPool.find((c) => c.id === parsedHint.categoryId)
        : undefined) ?? catPool[0];

    const lowerDesc = description.toLowerCase();
    const matchedSubKw = SUBSCRIPTION_KEYWORDS.find((kw) => lowerDesc.includes(kw));

    const sig = `${finalType}:${amount}:${lowerDesc.slice(0, 12)}`;
    recurringAmountCounter.set(sig, (recurringAmountCounter.get(sig) ?? 0) + 1);

    rows.push({
      rowIndex: idx + 1,
      date: parseCellDate(dateVal),
      description,
      amount,
      type: finalType,
      categoryId: matchedCat?.id ?? null,
      categoryName: matchedCat?.name ?? (finalType === "INCOME" ? "Thu nhập khác" : "Chi tiêu khác"),
      bucketId: finalType === "EXPENSE" ? (parsedHint?.bucketId ?? buckets[0]?.id ?? null) : null,
      bucketName: finalType === "EXPENSE" ? (parsedHint?.bucketName ?? buckets[0]?.name ?? null) : "Tự động phân bổ",
      paymentMethod: isMomoFile ? "E_WALLET" : "BANK_TRANSFER",
      isSubscriptionLeak: Boolean(matchedSubKw && finalType === "EXPENSE"),
      leakReason: matchedSubKw
        ? `Phát hiện dịch vụ định kỳ "${matchedSubKw.toUpperCase()}"`
        : undefined,
    });
  });

  // Also flag repeated identical expense charges in the same statement as potential subscription leaks
  for (const row of rows) {
    if (row.type === "EXPENSE" && !row.isSubscriptionLeak) {
      const sig = `${row.type}:${row.amount}:${row.description.toLowerCase().slice(0, 12)}`;
      if ((recurringAmountCounter.get(sig) ?? 0) >= 2) {
        row.isSubscriptionLeak = true;
        row.leakReason = "Khoản trừ tiền lặp lại giống nhau nhiều lần trong sao kê";
      }
    }
  }

  const subscriptionLeaks = rows.filter((r) => r.isSubscriptionLeak);
  const totalIncome = rows
    .filter((r) => r.type === "INCOME")
    .reduce((s, r) => s + r.amount, 0);
  const totalExpense = rows
    .filter((r) => r.type === "EXPENSE")
    .reduce((s, r) => s + r.amount, 0);

  return { rows, subscriptionLeaks, totalIncome, totalExpense };
}
