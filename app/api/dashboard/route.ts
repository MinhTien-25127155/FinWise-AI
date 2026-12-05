import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { ensureSystemMethodsAndCategories, seedDatabase } from "@/lib/seed-service";
import { computeWalletBalances } from "@/lib/wallet-service";
import { getMonthBounds, getMonthKey, getVietnamDateParts } from "@/lib/format";

export async function GET(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    await ensureSystemMethodsAndCategories(userId);

    if (userId === "default-user") {
      const txCount = await prisma.transaction.count({ where: { userId } });
      if (txCount === 0) {
        await seedDatabase({ reset: false, userId: "default-user" });
      }
    }

    const { searchParams } = new URL(request.url);
    const monthKey = searchParams.get("month") || getMonthKey();

    const sync = await recalculateMonthFinance(monthKey, userId);
    const [categories, methods, upcomingBills, activeDebts, wallets] = await Promise.all([
      prisma.category.findMany({
        where: { userId },
        orderBy: [{ type: "asc" }, { name: "asc" }],
      }),
      prisma.allocationMethod.findMany({
        where: { userId },
        include: { buckets: { orderBy: { sortOrder: "asc" } } },
        orderBy: { isSystem: "desc" },
      }),
      prisma.recurringBill.findMany({
        where: { userId, isActive: true },
        orderBy: { dayOfMonth: "asc" },
      }),
      prisma.debtRecord.findMany({
        where: { userId, status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
      }),
      computeWalletBalances(userId, monthKey),
    ]);

    const currentMonthKey = getMonthKey();
    const todayDay = getVietnamDateParts().day;
    const dueBills = upcomingBills
      .filter((b) => b.lastPaidMonth !== currentMonthKey && b.dayOfMonth - todayDay <= 10)
      .slice(0, 4);

    const dueCards = activeDebts
      .filter((d) => {
        const dueSoon =
          d.dueDay != null && d.dueDay - todayDay >= -2 && d.dueDay - todayDay <= 7;
        const stmtSoon =
          d.statementDay != null &&
          d.statementDay - todayDay >= 0 &&
          d.statementDay - todayDay <= 5;
        return dueSoon || stmtSoon;
      })
      .slice(0, 4);

    // Build 4-month trend chart data in a single DB query
    const [year, month] = monthKey.split("-").map(Number);
    const trendMonths: Array<{ month: string; label: string }> = [];
    for (let offset = 3; offset >= 0; offset--) {
      const d = new Date(Date.UTC(year, month - 1 - offset, 1));
      const mKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      trendMonths.push({
        month: mKey,
        label: `T${d.getUTCMonth() + 1}/${String(d.getUTCFullYear()).slice(-2)}`,
      });
    }

    const spanStart = getMonthBounds(trendMonths[0].month).start;
    const spanEnd = getMonthBounds(trendMonths[trendMonths.length - 1].month).end;
    const trendTxs = await prisma.transaction.findMany({
      where: {
        userId,
        type: { in: ["INCOME", "EXPENSE"] },
        date: { gte: spanStart, lte: spanEnd },
      },
      select: { amount: true, type: true, date: true },
    });

    const trendMap = new Map<string, { income: number; expense: number }>();
    for (const tm of trendMonths) trendMap.set(tm.month, { income: 0, expense: 0 });
    for (const tx of trendTxs) {
      const mk = getMonthKey(tx.date);
      const bucket = trendMap.get(mk);
      if (!bucket) continue;
      if (tx.type === "INCOME") bucket.income += tx.amount;
      else if (tx.type === "EXPENSE") bucket.expense += tx.amount;
    }

    const monthlyTrend = trendMonths.map((tm) => {
      const agg = trendMap.get(tm.month) ?? { income: 0, expense: 0 };
      return {
        month: tm.month,
        label: tm.label,
        income: agg.income,
        expense: agg.expense,
        savings: Math.max(0, agg.income - agg.expense),
      };
    });

    const catTotalsMap = new Map<
      string,
      { name: string; color: string; total: number }
    >();
    for (const tx of sync.monthTransactions) {
      if (tx.type !== "EXPENSE") continue;
      const catName = tx.category?.name ?? "Chi tiêu khác";
      const catColor = tx.category?.color ?? "#64748B";
      const existing = catTotalsMap.get(catName);
      if (existing) {
        existing.total += tx.amount;
      } else {
        catTotalsMap.set(catName, { name: catName, color: catColor, total: tx.amount });
      }
    }
    const categoryBreakdown = Array.from(catTotalsMap.values()).sort(
      (a, b) => b.total - a.total
    );

    return NextResponse.json({
      monthKey,
      profile: {
        id: sync.profile.id,
        name: sync.profile.name,
        currency: sync.profile.currency,
        monthlyIncomeGoal: sync.profile.monthlyIncomeGoal,
        minSavingsRatePercent: sync.profile.minSavingsRatePercent,
        activeMethodId: sync.profile.activeMethodId,
        hasGeminiKey: Boolean(
          sync.profile.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim()
        ),
      },
      activeMethod: sync.activeMethod,
      methods,
      categories,
      dueBills,
      dueCards,
      wallets,
      kpis: {
        totalIncome: sync.totalIncome,
        totalExpense: sync.totalExpense,
        netSavings: sync.evaluation.netSavings,
        actualSavingsRate: sync.evaluation.actualSavingsRate,
        targetSavingsPercent: sync.evaluation.targetSavingsPercent,
        targetSavingsAmount: sync.evaluation.targetSavingsAmount,
        savingsGap: sync.evaluation.savingsGap,
        dailyCutNeeded: sync.evaluation.dailyCutNeeded,
        dailySafeToSpend: sync.evaluation.dailySafeToSpend,
        remainingDays: sync.evaluation.remainingDays,
        monthTimeRatio: sync.evaluation.monthTimeRatio,
      },
      healthScore: sync.evaluation.healthScore,
      alerts: sync.alerts,
      recentTransactions: sync.monthTransactions.slice(0, 8),
      monthlyTrend,
      categoryBreakdown,
    });
  } catch (error) {
    console.error("GET /api/dashboard error:", error);
    return NextResponse.json(
      { error: "Không thể tải dữ liệu tổng quan." },
      { status: 500 }
    );
  }
}
