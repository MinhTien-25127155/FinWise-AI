export function formatVND(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const formatted = new Intl.NumberFormat("vi-VN").format(abs);
  return `${rounded < 0 ? "-" : ""}${formatted} ₫`;
}

export function formatCompactVND(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, "")} tỷ`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}tr`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}k`;
  }
  return `${sign}${Math.round(abs)}₫`;
}

/**
 * Parses Vietnamese shorthand money strings into integer VND:
 * Examples: "50k" -> 50000, "1.5tr" -> 1500000, "1,5tr" -> 1500000,
 * "1tr2" -> 1200000, "2m" -> 2000000, "150.000" -> 150000, "500 nghìn" -> 500000
 */
export function parseVietnameseAmount(raw: string): number | null {
  const text = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!text) return null;

  // Pattern like "1tr2" or "1tr50" or "2 triệu 5"
  const compoundMillion = text.match(/^(\d+)\s*(?:tr|triệu|trieu|m)\s*(\d{1,3})$/);
  if (compoundMillion) {
    const major = Number(compoundMillion[1]);
    const minorRaw = compoundMillion[2];
    const minorScale = minorRaw.length === 1 ? 100_000 : minorRaw.length === 2 ? 10_000 : 1_000;
    return major * 1_000_000 + Number(minorRaw) * minorScale;
  }

  // Pattern with explicit suffix: tr / triệu / m / k / nghìn / ngàn
  const suffixMatch = text.match(
    /^(\d+(?:[.,]\d+)?)\s*(tr|triệu|trieu|m|tỷ|ty|k|nghìn|nghin|ngàn|ngan|đ|d|vnd|vnđ)?$/
  );
  if (suffixMatch) {
    const numStr = suffixMatch[1];
    const suffix = suffixMatch[2] ?? "";

    // If no suffix and dots look like thousand separators (e.g. "150.000" or "1.500.000")
    if (!suffix && /^\d{1,3}(?:\.\d{3})+$/.test(numStr)) {
      return Number(numStr.replace(/\./g, ""));
    }
    if (!suffix && /^\d{1,3}(?:,\d{3})+$/.test(numStr)) {
      return Number(numStr.replace(/,/g, ""));
    }

    const normalized = Number(numStr.replace(",", "."));
    if (Number.isNaN(normalized) || normalized <= 0) return null;

    if (suffix === "tỷ" || suffix === "ty") return Math.round(normalized * 1_000_000_000);
    if (suffix === "tr" || suffix === "triệu" || suffix === "trieu" || suffix === "m") {
      return Math.round(normalized * 1_000_000);
    }
    if (suffix === "k" || suffix === "nghìn" || suffix === "nghin" || suffix === "ngàn" || suffix === "ngan") {
      return Math.round(normalized * 1_000);
    }
    return Math.round(normalized);
  }

  // Fallback for formatted numbers like "1.500.000 đ"
  const formattedMatch = text.match(/^(\d{1,3}(?:[.,]\d{3})+)\s*(?:đ|d|vnd|vnđ)?$/);
  if (formattedMatch) {
    return Number(formattedMatch[1].replace(/[.,]/g, ""));
  }

  return null;
}

export function getMonthKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return getMonthKey(d);
}

export function getMonthBounds(monthKey: string): { start: Date; end: Date } {
  const [year, month] = monthKey.split("-").map(Number);
  const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const end = new Date(year, month, 0, 23, 59, 59, 999);
  return { start, end };
}

export function getMonthProgress(
  monthKey: string,
  asOf: Date = new Date()
): {
  currentDay: number;
  totalDays: number;
  remainingDays: number;
  monthTimeRatio: number;
  isCurrentMonth: boolean;
} {
  const [year, month] = monthKey.split("-").map(Number);
  const totalDays = new Date(year, month, 0).getDate();
  const currentMonthKey = getMonthKey(asOf);
  const isCurrentMonth = monthKey === currentMonthKey;

  let currentDay = totalDays;
  if (isCurrentMonth) {
    currentDay = Math.max(1, Math.min(totalDays, asOf.getDate()));
  } else if (monthKey > currentMonthKey) {
    currentDay = 1;
  }

  const remainingDays = Math.max(1, totalDays - currentDay + 1);
  const monthTimeRatio = (currentDay / totalDays) * 100;

  return {
    currentDay,
    totalDays,
    remainingDays,
    monthTimeRatio,
    isCurrentMonth,
  };
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: "Tiền mặt",
  BANK_TRANSFER: "Chuyển khoản",
  E_WALLET: "Ví điện tử",
  CREDIT_CARD: "Thẻ tín dụng",
};
