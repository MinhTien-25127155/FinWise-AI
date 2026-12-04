// c:/Users/PC/AppForSelf/FinWise-AI/app/api/insights/route.ts
// TypeScript / Next.js API Route / Node / FinWise AI

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { getMonthBounds, getMonthKey } from "@/lib/format";
import {
  buildMonthOverMonthInsights,
  buildSpendingCalendar,
  buildTagSummary,
  getPreviousMonthKey,
} from "@/lib/insights-engine";

export async function GET(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const { searchParams } = new URL(request.url);
    const monthKey = searchParams.get("month") || getMonthKey();
    const prevMonthKey = getPreviousMonthKey(monthKey);

    const currBounds = getMonthBounds(monthKey);
    const prevBounds = getMonthBounds(prevMonthKey);

    const [currentTxs, prevTxs] = await Promise.all([
      prisma.transaction.findMany({
        where: { userId, date: { gte: currBounds.start, lte: currBounds.end } },
        include: { category: { select: { name: true, color: true } } },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      }),
      prisma.transaction.findMany({
        where: { userId, date: { gte: prevBounds.start, lte: prevBounds.end } },
        include: { category: { select: { name: true, color: true } } },
      }),
    ]);

    const calendar = buildSpendingCalendar(monthKey, currentTxs);
    const mom = buildMonthOverMonthInsights(prevMonthKey, currentTxs, prevTxs);
    const tagSummary = buildTagSummary(currentTxs);

    const topExpenses = currentTxs
      .filter((t) => t.type === "EXPENSE")
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8)
      .map((t) => ({
        id: t.id,
        description: t.description,
        amount: t.amount,
        date: t.date,
        categoryName: t.category?.name ?? "Chi tiêu khác",
        tags: t.tags,
      }));

    return NextResponse.json({
      monthKey,
      calendar,
      mom,
      tagSummary,
      topExpenses,
    });
  } catch (error) {
    console.error("GET /api/insights error:", error);
    return NextResponse.json(
      { error: "Không thể tải dữ liệu phân tích tháng." },
      { status: 500 }
    );
  }
}
