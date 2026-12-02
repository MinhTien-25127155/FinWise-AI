import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { getMonthKey } from "@/lib/format";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const monthKey = searchParams.get("month") || getMonthKey();
    const sync = await recalculateMonthFinance(monthKey);
    return NextResponse.json({
      alerts: sync.alerts,
      evaluation: sync.evaluation,
    });
  } catch (error) {
    console.error("GET /api/alerts error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách cảnh báo." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    if (body.markAllRead) {
      const monthKey = body.monthKey || getMonthKey();
      await prisma.alert.updateMany({
        where: { monthKey },
        data: { isRead: true },
      });
    } else if (body.id) {
      await prisma.alert.update({
        where: { id: body.id },
        data: { isRead: body.isRead ?? true },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("PATCH /api/alerts error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật trạng thái cảnh báo." },
      { status: 500 }
    );
  }
}
