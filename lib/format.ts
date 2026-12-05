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

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Computes calendar date parts in Vietnam time (Asia/Ho_Chi_Minh, UTC+7),
 * independent of the host server's timezone (e.g. UTC on Vercel).
 */
export function getVietnamDateParts(date: Date = new Date()): {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  dayOfWeek: number; // 0 = Sun, 1 = Mon, ... 6 = Sat
} {
  const shifted = new Date(date.getTime() + VN_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    dayOfWeek: shifted.getUTCDay(),
  };
}

export function getVietnamDateString(date: Date = new Date()): string {
  const { year, month, day } = getVietnamDateParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getVietnamDayBounds(date: Date = new Date()): {
  start: Date;
  end: Date;
} {
  const dateStr = getVietnamDateString(date);
  return {
    start: new Date(`${dateStr}T00:00:00.000+07:00`),
    end: new Date(`${dateStr}T23:59:59.999+07:00`),
  };
}

export function getVietnamWeekBounds(date: Date = new Date()): {
  start: Date;
  end: Date;
} {
  const { year, month, day, dayOfWeek } = getVietnamDateParts(date);
  const offsetToMonday = (dayOfWeek + 6) % 7;
  const mondayUtc = new Date(Date.UTC(year, month - 1, day - offsetToMonday));
  const startStr = `${mondayUtc.getUTCFullYear()}-${String(mondayUtc.getUTCMonth() + 1).padStart(2, "0")}-${String(mondayUtc.getUTCDate()).padStart(2, "0")}`;
  const endStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return {
    start: new Date(`${startStr}T00:00:00.000+07:00`),
    end: new Date(`${endStr}T23:59:59.999+07:00`),
  };
}

export function getMonthKey(date: Date = new Date()): string {
  const { year, month } = getVietnamDateParts(date);
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function getMonthBounds(monthKey: string): { start: Date; end: Date } {
  const [year, month] = monthKey.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  const dd = String(lastDay).padStart(2, "0");
  const start = new Date(`${year}-${mm}-01T00:00:00.000+07:00`);
  const end = new Date(`${year}-${mm}-${dd}T23:59:59.999+07:00`);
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
  const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const currentMonthKey = getMonthKey(asOf);
  const isCurrentMonth = monthKey === currentMonthKey;

  let currentDay = totalDays;
  if (isCurrentMonth) {
    currentDay = Math.max(1, Math.min(totalDays, getVietnamDateParts(asOf).day));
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
