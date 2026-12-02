import { NextRequest, NextResponse } from "next/server";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { buildEndOfMonthForecast } from "@/lib/forecast-engine";
import { getMonthKey } from "@/lib/format";

export async function GET(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const { searchParams } = new URL(request.url);
    const monthKey = searchParams.get("month") || getMonthKey();

    const sync = await recalculateMonthFinance(monthKey, userId);

    const forecast = buildEndOfMonthForecast({
      monthKey,
      totalIncome: sync.totalIncome,
      targetSavingsPercent: sync.evaluation.targetSavingsPercent,
      transactions: sync.monthTransactions.map((tx) => ({
        amount: tx.amount,
        type: tx.type,
        date: tx.date,
        categoryId: tx.categoryId,
        categoryName: tx.category?.name,
        categoryColor: tx.category?.color,
        bucketType: tx.bucket?.bucketType ?? tx.category?.targetBucketType,
      })),
    });

    return NextResponse.json({ forecast });
  } catch (error) {
    console.error("GET /api/forecast error:", error);
    return NextResponse.json(
      { error: "Không thể tính dự báo dòng tiền." },
      { status: 500 }
    );
  }
}
