import { NextRequest, NextResponse } from "next/server";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { getMonthKey } from "@/lib/format";

export async function GET(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const { searchParams } = new URL(request.url);
    const monthKey = searchParams.get("month") || getMonthKey();
    const sync = await recalculateMonthFinance(monthKey, userId);
    return NextResponse.json({
      activeMethod: sync.activeMethod,
      buckets: sync.activeMethod.buckets,
      alerts: sync.alerts,
    });
  } catch (error) {
    console.error("GET /api/buckets error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách hũ tài chính." },
      { status: 500 }
    );
  }
}
