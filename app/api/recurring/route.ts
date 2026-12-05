import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance, getOrCreateProfile } from "@/lib/finance-sync";
import { calculateAllocation } from "@/lib/allocation-engine";
import { getMonthKey, getVietnamDateParts } from "@/lib/format";

export async function GET() {
  try {
    const userId = await getActiveUserId();
    const bills = await prisma.recurringBill.findMany({
      where: { userId },
      orderBy: [{ dayOfMonth: "asc" }, { createdAt: "desc" }],
    });
    const currentMonthKey = getMonthKey();
    const todayDay = getVietnamDateParts().day;

    const enriched = bills.map((b) => {
      const isPaidThisMonth = b.lastPaidMonth === currentMonthKey;
      const daysUntilDue = b.dayOfMonth - todayDay;
      const isDueSoon = !isPaidThisMonth && b.isActive && daysUntilDue <= 5;
      return { ...b, isPaidThisMonth, daysUntilDue, isDueSoon };
    });

    return NextResponse.json({ bills: enriched, currentMonthKey });
  } catch (error) {
    console.error("GET /api/recurring error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách hóa đơn định kỳ." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const amount = Math.round(Number(body.amount));
    if (!body.name || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên hóa đơn và số tiền hợp lệ." },
        { status: 400 }
      );
    }

    const bill = await prisma.recurringBill.create({
      data: {
        userId,
        name: String(body.name).trim(),
        amount,
        type: body.type === "INCOME" ? "INCOME" : "EXPENSE",
        dayOfMonth: Math.min(31, Math.max(1, Number(body.dayOfMonth) || 1)),
        paymentMethod: body.paymentMethod || "BANK_TRANSFER",
        walletId: body.walletId || null,
        categoryId: body.categoryId || null,
        bucketId: body.bucketId || null,
        autoPay: Boolean(body.autoPay),
        note: body.note ? String(body.note).trim() : null,
      },
    });
    return NextResponse.json({ bill }, { status: 201 });
  } catch (error) {
    console.error("POST /api/recurring error:", error);
    return NextResponse.json(
      { error: "Không thể tạo hóa đơn định kỳ." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const id = String(body.id || "");
    const bill = await prisma.recurringBill.findFirst({
      where: { id, userId },
    });
    if (!bill) {
      return NextResponse.json(
        { error: "Không tìm thấy hóa đơn định kỳ." },
        { status: 404 }
      );
    }

    if (body.action === "payNow") {
      const currentMonthKey = getMonthKey();
      const profile = await getOrCreateProfile(userId);
      const activeMethod = profile.activeMethodId
        ? await prisma.allocationMethod.findFirst({
            where: { id: profile.activeMethodId, userId },
            include: { buckets: { orderBy: { sortOrder: "asc" } } },
          })
        : null;

      if (bill.type === "INCOME" && activeMethod) {
        const allocs = calculateAllocation(bill.amount, activeMethod.buckets);
        await prisma.transaction.create({
          data: {
            userId,
            amount: bill.amount,
            type: "INCOME",
            description: `${bill.name} (Định kỳ)`,
            paymentMethod: bill.paymentMethod,
            walletId: bill.walletId ?? null,
            date: new Date(),
            categoryId: bill.categoryId,
            isAllocated: true,
            allocations: {
              create: allocs.map((a) => ({
                bucketId: a.bucketId,
                percentage: a.percentage,
                amount: a.amount,
              })),
            },
          },
        });
      } else {
        await prisma.transaction.create({
          data: {
            userId,
            amount: bill.amount,
            type: "EXPENSE",
            description: `${bill.name} (Định kỳ)`,
            paymentMethod: bill.paymentMethod,
            walletId: bill.walletId ?? null,
            date: new Date(),
            categoryId: bill.categoryId,
            bucketId: bill.bucketId,
          },
        });
      }

      const updated = await prisma.recurringBill.update({
        where: { id: bill.id },
        data: { lastPaidMonth: currentMonthKey },
      });

      const sync = await recalculateMonthFinance(currentMonthKey, userId);
      return NextResponse.json({ bill: updated, alerts: sync.alerts });
    }

    const updated = await prisma.recurringBill.update({
      where: { id: bill.id },
      data: {
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : bill.isActive,
        autoPay: body.autoPay !== undefined ? Boolean(body.autoPay) : bill.autoPay,
        amount: body.amount !== undefined ? Math.round(Number(body.amount)) : bill.amount,
        dayOfMonth:
          body.dayOfMonth !== undefined
            ? Math.min(31, Math.max(1, Number(body.dayOfMonth)))
            : bill.dayOfMonth,
      },
    });
    return NextResponse.json({ bill: updated });
  } catch (error) {
    console.error("PATCH /api/recurring error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật hóa đơn định kỳ." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Thiếu ID." }, { status: 400 });
    await prisma.recurringBill.deleteMany({ where: { id, userId } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/recurring error:", error);
    return NextResponse.json(
      { error: "Không thể xóa hóa đơn định kỳ." },
      { status: 500 }
    );
  }
}
