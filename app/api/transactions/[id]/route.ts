import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { calculateAllocation } from "@/lib/allocation-engine";
import { learnRuleFromTransaction } from "@/lib/category-learner";
import { normalizeTagsString } from "@/lib/insights-engine";
import { getMonthKey } from "@/lib/format";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getActiveUserId();
    const { id } = await context.params;
    const body = await request.json();

    const existing = await prisma.transaction.findFirst({
      where: { id, userId },
      include: { allocations: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Không tìm thấy giao dịch." },
        { status: 404 }
      );
    }

    const newAmount =
      body.amount !== undefined ? Math.round(Number(body.amount)) : existing.amount;
    if (!Number.isFinite(newAmount) || newAmount <= 0) {
      return NextResponse.json(
        { error: "Số tiền không hợp lệ." },
        { status: 400 }
      );
    }

    const newDate = body.date ? new Date(body.date) : existing.date;
    const newType = body.type ?? existing.type;

    const updated = await prisma.transaction.update({
      where: { id },
      data: {
        amount: newAmount,
        type: newType,
        description:
          body.description !== undefined
            ? String(body.description).trim()
            : existing.description,
        note: body.note !== undefined ? body.note : existing.note,
        tags:
          body.tags !== undefined
            ? normalizeTagsString(body.tags)
            : existing.tags,
        paymentMethod: body.paymentMethod ?? existing.paymentMethod,
        walletId: body.walletId !== undefined ? body.walletId : existing.walletId,
        date: newDate,
        categoryId:
          body.categoryId !== undefined ? body.categoryId : existing.categoryId,
        bucketId:
          body.bucketId !== undefined ? body.bucketId : existing.bucketId,
        toBucketId:
          body.toBucketId !== undefined ? body.toBucketId : existing.toBucketId,
      },
    });

    // If INCOME and already allocated, refresh allocations proportionally
    if (newType === "INCOME" && existing.isAllocated) {
      const profile = await prisma.userProfile.findUnique({
        where: { id: userId },
      });
      if (profile?.activeMethodId) {
        const method = await prisma.allocationMethod.findFirst({
          where: { id: profile.activeMethodId, userId },
          include: { buckets: { orderBy: { sortOrder: "asc" } } },
        });
        if (method) {
          const freshAllocs = calculateAllocation(newAmount, method.buckets);
          await prisma.transactionAllocation.deleteMany({
            where: { transactionId: id },
          });
          await prisma.transactionAllocation.createMany({
            data: freshAllocs.map((a) => ({
              transactionId: id,
              bucketId: a.bucketId,
              percentage: a.percentage,
              amount: a.amount,
            })),
          });
        }
      }
    }

    if (updated.type === "EXPENSE") {
      await learnRuleFromTransaction(
        userId,
        updated.description,
        updated.categoryId,
        updated.bucketId
      );
    }

    const sync = await recalculateMonthFinance(getMonthKey(newDate), userId);
    if (getMonthKey(existing.date) !== getMonthKey(newDate)) {
      await recalculateMonthFinance(getMonthKey(existing.date), userId);
    }

    return NextResponse.json({
      transaction: updated,
      alerts: sync.alerts,
    });
  } catch (error) {
    console.error("PATCH /api/transactions/[id] error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật giao dịch." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getActiveUserId();
    const { id } = await context.params;
    const existing = await prisma.transaction.findFirst({ where: { id, userId } });
    if (!existing) {
      return NextResponse.json(
        { error: "Không tìm thấy giao dịch." },
        { status: 404 }
      );
    }

    await prisma.transaction.delete({ where: { id } });
    const sync = await recalculateMonthFinance(getMonthKey(existing.date), userId);

    return NextResponse.json({
      deleted: true,
      alerts: sync.alerts,
    });
  } catch (error) {
    console.error("DELETE /api/transactions/[id] error:", error);
    return NextResponse.json(
      { error: "Không thể xóa giao dịch." },
      { status: 500 }
    );
  }
}
