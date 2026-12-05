// c:/Users/PC/AppForSelf/FinWise-AI/lib/insights-engine.ts
// TypeScript / Pure Domain Engine / Node + Browser / FinWise AI

import { getVietnamDateParts } from "./format";

export interface InsightTxInput {
  id: string;
  amount: number;
  type: string;
  description: string;
  date: Date | string;
  tags?: string | null;
  category?: { name: string; color: string } | null;
}

export interface CalendarDayCell {
  dateKey: string; // "YYYY-MM-DD"
  day: number;
  expense: number;
  income: number;
  count: number;
  intensity: 0 | 1 | 2 | 3 | 4;
  isToday: boolean;
  isFuture: boolean;
}

export interface SpendingCalendarResult {
  monthKey: string;
  leadingEmptyDays: number; // Monday = 0 .. Sunday = 6
  days: CalendarDayCell[];
  noSpendDays: number;
  currentNoSpendStreak: number;
  bestNoSpendStreak: number;
  avgDailyExpense: number;
  peakDay: { day: number; expense: number } | null;
}

export interface MoMCategoryDelta {
  name: string;
  color: string;
  current: number;
  previous: number;
  delta: number;
  pctChange: number | null;
}

export interface MoMInsightsResult {
  prevMonthKey: string;
  currentIncome: number;
  prevIncome: number;
  incomeDeltaPct: number | null;
  currentExpense: number;
  prevExpense: number;
  expenseDeltaPct: number | null;
  currentSavings: number;
  prevSavings: number;
  categories: MoMCategoryDelta[];
  topIncreases: MoMCategoryDelta[];
  topDecreases: MoMCategoryDelta[];
}

export interface TagSummaryItem {
  tag: string;
  expense: number;
  income: number;
  count: number;
}

export function normalizeTagsString(raw?: string | null): string | null {
  if (!raw) return null;
  const parts = raw
    .split(/[,\s]+/)
    .map((t) =>
      t
        .trim()
        .replace(/^#+/, "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "d")
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, "")
    )
    .filter((t) => t.length >= 2 && t.length <= 24);
  const unique = Array.from(new Set(parts)).slice(0, 6);
  return unique.length > 0 ? unique.join(",") : null;
}

export function parseTagsList(tags?: string | null): string[] {
  if (!tags) return [];
  return tags
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function buildSpendingCalendar(
  monthKey: string,
  transactions: InsightTxInput[],
  asOfDate: Date = new Date()
): SpendingCalendarResult {
  const [year, month] = monthKey.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstWeekdayMon0 = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;

  const vnToday = getVietnamDateParts(asOfDate);
  const todayKey = `${vnToday.year}-${String(vnToday.month).padStart(2, "0")}-${String(vnToday.day).padStart(2, "0")}`;
  const todayMidnight = Date.UTC(vnToday.year, vnToday.month - 1, vnToday.day);

  const dailyExp = new Map<number, number>();
  const dailyInc = new Map<number, number>();
  const dailyCnt = new Map<number, number>();

  for (const tx of transactions) {
    const d = tx.date instanceof Date ? tx.date : new Date(tx.date);
    const vnTx = getVietnamDateParts(d);
    if (vnTx.year !== year || vnTx.month !== month) continue;
    const day = vnTx.day;
    dailyCnt.set(day, (dailyCnt.get(day) ?? 0) + 1);
    if (tx.type === "EXPENSE") {
      dailyExp.set(day, (dailyExp.get(day) ?? 0) + tx.amount);
    } else if (tx.type === "INCOME") {
      dailyInc.set(day, (dailyInc.get(day) ?? 0) + tx.amount);
    }
  }

  const nonZeroExpenses = Array.from(dailyExp.values()).filter((v) => v > 0);
  const maxExpense = nonZeroExpenses.length > 0 ? Math.max(...nonZeroExpenses) : 0;

  let elapsedDays = 0;
  let totalExpense = 0;
  let noSpendDays = 0;
  let runningStreak = 0;
  let bestNoSpendStreak = 0;
  let peakDay: { day: number; expense: number } | null = null;

  const days: CalendarDayCell[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const cellTime = Date.UTC(year, month - 1, day);
    const isFuture = cellTime > todayMidnight;
    const isToday = dateKey === todayKey;
    const expense = Math.round(dailyExp.get(day) ?? 0);
    const income = Math.round(dailyInc.get(day) ?? 0);
    const count = dailyCnt.get(day) ?? 0;

    let intensity: 0 | 1 | 2 | 3 | 4 = 0;
    if (expense > 0 && maxExpense > 0) {
      const ratio = expense / maxExpense;
      if (ratio >= 0.75) intensity = 4;
      else if (ratio >= 0.45) intensity = 3;
      else if (ratio >= 0.2) intensity = 2;
      else intensity = 1;
    }

    if (!isFuture) {
      elapsedDays += 1;
      totalExpense += expense;
      if (expense === 0) {
        noSpendDays += 1;
        runningStreak += 1;
        if (runningStreak > bestNoSpendStreak) bestNoSpendStreak = runningStreak;
      } else {
        runningStreak = 0;
      }
    }

    if (expense > 0 && (!peakDay || expense > peakDay.expense)) {
      peakDay = { day, expense };
    }

    days.push({
      dateKey,
      day,
      expense,
      income,
      count,
      intensity,
      isToday,
      isFuture,
    });
  }

  return {
    monthKey,
    leadingEmptyDays: firstWeekdayMon0,
    days,
    noSpendDays,
    currentNoSpendStreak: runningStreak,
    bestNoSpendStreak,
    avgDailyExpense: elapsedDays > 0 ? Math.round(totalExpense / elapsedDays) : 0,
    peakDay,
  };
}

function pctDelta(curr: number, prev: number): number | null {
  if (prev <= 0) return curr > 0 ? 100 : null;
  return Math.round(((curr - prev) / prev) * 100);
}

export function buildMonthOverMonthInsights(
  prevMonthKey: string,
  currentTxs: InsightTxInput[],
  prevTxs: InsightTxInput[]
): MoMInsightsResult {
  const sumByType = (list: InsightTxInput[], type: string) =>
    Math.round(list.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0));

  const currentIncome = sumByType(currentTxs, "INCOME");
  const prevIncome = sumByType(prevTxs, "INCOME");
  const currentExpense = sumByType(currentTxs, "EXPENSE");
  const prevExpense = sumByType(prevTxs, "EXPENSE");

  const catMap = new Map<
    string,
    { name: string; color: string; current: number; previous: number }
  >();

  for (const tx of currentTxs) {
    if (tx.type !== "EXPENSE") continue;
    const name = tx.category?.name ?? "Chi tiêu khác";
    const color = tx.category?.color ?? "#64748B";
    const row = catMap.get(name) ?? { name, color, current: 0, previous: 0 };
    row.current += Math.round(tx.amount);
    catMap.set(name, row);
  }

  for (const tx of prevTxs) {
    if (tx.type !== "EXPENSE") continue;
    const name = tx.category?.name ?? "Chi tiêu khác";
    const color = tx.category?.color ?? "#64748B";
    const row = catMap.get(name) ?? { name, color, current: 0, previous: 0 };
    row.previous += Math.round(tx.amount);
    catMap.set(name, row);
  }

  const categories: MoMCategoryDelta[] = Array.from(catMap.values())
    .map((r) => ({
      ...r,
      delta: r.current - r.previous,
      pctChange: pctDelta(r.current, r.previous),
    }))
    .sort((a, b) => b.current - a.current);

  const topIncreases = [...categories]
    .filter((c) => c.delta > 0)
    .sort((a, b) => b.delta - a.delta)
    .slice(0, 3);

  const topDecreases = [...categories]
    .filter((c) => c.delta < 0)
    .sort((a, b) => a.delta - b.delta)
    .slice(0, 3);

  return {
    prevMonthKey,
    currentIncome,
    prevIncome,
    incomeDeltaPct: pctDelta(currentIncome, prevIncome),
    currentExpense,
    prevExpense,
    expenseDeltaPct: pctDelta(currentExpense, prevExpense),
    currentSavings: currentIncome - currentExpense,
    prevSavings: prevIncome - prevExpense,
    categories,
    topIncreases,
    topDecreases,
  };
}

export function buildTagSummary(transactions: InsightTxInput[]): TagSummaryItem[] {
  const map = new Map<string, TagSummaryItem>();
  for (const tx of transactions) {
    const tags = parseTagsList(tx.tags);
    for (const tag of tags) {
      const existing = map.get(tag) ?? { tag, expense: 0, income: 0, count: 0 };
      existing.count += 1;
      if (tx.type === "EXPENSE") existing.expense += Math.round(tx.amount);
      if (tx.type === "INCOME") existing.income += Math.round(tx.amount);
      map.set(tag, existing);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.expense - a.expense);
}
