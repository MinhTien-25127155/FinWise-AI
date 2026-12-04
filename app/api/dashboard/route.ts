import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { ensureSystemMethodsAndCategories, seedDatabase } from "@/lib/seed-service";
import { computeWalletBalances } from "@/lib/wallet-service";
import { getMonthBounds, getMonthKey } from "@/lib/format";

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
    const [categories, methods, upcomingBills, wallets] = await Promise.all([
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
      computeWalletBalances(userId, monthKey),
    ]);

    const currentMonthKey = getMonthKey();
    const todayDay = new Date().getDate();
    const dueBills = upcomingBills
      .filter((b) => b.lastPaidMonth !== currentMonthKey && b.dayOfMonth - todayDay <= 10)
      .slice(0, 4);

    // Build 4-month trend chart data ending at monthKey
    const [year, month] = monthKey.split("-").map(Number);
    const monthlyTrend: Array<{
      month: string;
      label: string;
      income: number;
      expense: number;
      savings: number;
    }> = [];

    for (let offset = 3; offset >= 0; offset--) {
      const d = new Date(year, month - 1 - offset, 1);
      const mKey = getMonthKey(d);
      const { start, end } = getMonthBounds(mKey);
      const txs = await prisma.transaction.findMany({
        where: { userId, date: { gte: start, lte: end } },
        select: { amount: true, type: true },
      });
      const inc = txs
        .filter((t) => t.type === "INCOME")
        .reduce((s, t) => s + t.amount, 0);
      const exp = txs
        .filter((t) => t.type === "EXPENSE")
        .reduce((s, t) => s + t.amount, 0);
      monthlyTrend.push({
        month: mKey,
        label: `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}`,
        income: inc,
        expense: exp,
        savings: Math.max(0, inc - exp),
      });
    }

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
