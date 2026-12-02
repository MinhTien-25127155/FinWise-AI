import { NextRequest, NextResponse } from "next/server";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { getMonthKey } from "@/lib/format";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const monthKey = searchParams.get("month") || getMonthKey();
    const sync = await recalculateMonthFinance(monthKey);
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
