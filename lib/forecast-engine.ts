import { getMonthProgress } from "./format";

export interface ForecastDayPoint {
  day: number;
  label: string;
  actualBalance: number | null;
  projectedBalance: number | null;
  targetFloor: number;
}

export interface ForecastCategorySlice {
  categoryId: string;
  name: string;
  color: string;
  total: number;
  isDiscretionary: boolean;
}

export interface ForecastResult {
  monthKey: string;
  currentDay: number;
  totalDays: number;
  remainingDays: number;
  totalIncome: number;
  totalExpense: number;
  currentNetBalance: number;
  avgDailySpend: number;
  projectedMonthEndExpense: number;
  projectedMonthEndBalance: number;
  targetSavingsAmount: number;
  willMeetSavingsTarget: boolean;
  dailySeries: ForecastDayPoint[];
  categorySlices: ForecastCategorySlice[];
}

export function buildEndOfMonthForecast(params: {
  monthKey: string;
  asOfDate?: Date;
  totalIncome: number;
  targetSavingsPercent: number;
  transactions: Array<{
    amount: number;
    type: string;
    date: Date;
    categoryId?: string | null;
    categoryName?: string | null;
    categoryColor?: string | null;
    bucketType?: string | null;
  }>;
}): ForecastResult {
  const { monthKey, asOfDate = new Date(), totalIncome, targetSavingsPercent, transactions } = params;
  const { currentDay, totalDays, remainingDays } = getMonthProgress(monthKey, asOfDate);

  const dailyIncome = new Map<number, number>();
  const dailyExpense = new Map<number, number>();
  const catMap = new Map<string, ForecastCategorySlice>();

  let totalExpense = 0;
  let discretionaryExpense = 0;

  for (const tx of transactions) {
    const day = new Date(tx.date).getDate();
    if (tx.type === "INCOME") {
      dailyIncome.set(day, (dailyIncome.get(day) ?? 0) + tx.amount);
    } else if (tx.type === "EXPENSE") {
      totalExpense += tx.amount;
      dailyExpense.set(day, (dailyExpense.get(day) ?? 0) + tx.amount);
      const isDisc = tx.bucketType !== "ESSENTIAL";
      if (isDisc) discretionaryExpense += tx.amount;

      const cId = tx.categoryId ?? "other";
      const existing = catMap.get(cId);
      if (existing) {
        existing.total += tx.amount;
      } else {
        catMap.set(cId, {
          categoryId: cId,
          name: tx.categoryName ?? "Chi tiêu khác",
          color: tx.categoryColor ?? "#64748B",
          total: tx.amount,
          isDiscretionary: isDisc,
        });
      }
    }
  }

  // Smooth daily burn rate: avoid exaggerating day-1 fixed rent across all 30 days
  // Project remaining daily spend using discretionary pace + 25% essential residual pace
  const essentialExpense = Math.max(0, totalExpense - discretionaryExpense);
  const rawDailyAvg = currentDay > 0 ? totalExpense / currentDay : 0;
  const realisticDailyRemainingSpend =
    currentDay <= 5
      ? Math.round((discretionaryExpense / Math.max(1, currentDay)) * 0.45 + (essentialExpense * 0.15) / Math.max(1, remainingDays))
      : Math.round(rawDailyAvg * 0.75);

  const avgDailySpend = Math.round(realisticDailyRemainingSpend);
  const targetSavingsAmount = Math.round((totalIncome * targetSavingsPercent) / 100);

  const dailySeries: ForecastDayPoint[] = [];
  let runningBalance = 0;

  for (let d = 1; d <= totalDays; d++) {
    if (d <= currentDay) {
      runningBalance += (dailyIncome.get(d) ?? 0) - (dailyExpense.get(d) ?? 0);
      dailySeries.push({
        day: d,
        label: `N${d}`,
        actualBalance: Math.round(runningBalance),
        projectedBalance: d === currentDay ? Math.round(runningBalance) : null,
        targetFloor: targetSavingsAmount,
      });
    } else {
      const daysAhead = d - currentDay;
      const projected = Math.round(runningBalance - avgDailySpend * daysAhead);
      dailySeries.push({
        day: d,
        label: `N${d}`,
        actualBalance: null,
        projectedBalance: projected,
        targetFloor: targetSavingsAmount,
      });
    }
  }

  const currentNetBalance = Math.round(totalIncome - totalExpense);
  const projectedMonthEndExpense = Math.round(
    totalExpense + avgDailySpend * Math.max(0, totalDays - currentDay)
  );
  const projectedMonthEndBalance = Math.round(totalIncome - projectedMonthEndExpense);

  const categorySlices = Array.from(catMap.values()).sort((a, b) => b.total - a.total);

  return {
    monthKey,
    currentDay,
    totalDays,
    remainingDays,
    totalIncome,
    totalExpense,
    currentNetBalance,
    avgDailySpend,
    projectedMonthEndExpense,
    projectedMonthEndBalance,
    targetSavingsAmount,
    willMeetSavingsTarget: projectedMonthEndBalance >= targetSavingsAmount,
    dailySeries,
    categorySlices,
  };
}
