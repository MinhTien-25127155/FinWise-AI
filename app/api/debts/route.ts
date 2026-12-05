import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { ensureUserWallets, resolveWalletByIdOrMethod } from "@/lib/wallet-service";
import { getMonthKey } from "@/lib/format";

export async function GET() {
  try {
    const userId = await getActiveUserId();
    const records = await prisma.debtRecord.findMany({
      where: { userId },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    });
    return NextResponse.json({ records });
  } catch (error) {
    console.error("GET /api/debts error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách thẻ tín dụng & công nợ." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const totalAmount = Math.round(Number(body.totalAmount));
    const remainingAmount =
      body.remainingAmount !== undefined
        ? Math.round(Number(body.remainingAmount))
        : totalAmount;

    if (!body.title || !Number.isFinite(totalAmount) || totalAmount <= 0) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên khoản và số tiền hợp lệ." },
        { status: 400 }
      );
    }

    const record = await prisma.debtRecord.create({
      data: {
        userId,
        kind: body.kind || "LENT",
        title: String(body.title).trim(),
        counterparty: body.counterparty ? String(body.counterparty).trim() : null,
        totalAmount,
        remainingAmount: Math.max(0, remainingAmount),
        monthlyPayment: Math.max(0, Math.round(Number(body.monthlyPayment) || 0)),
        statementDay: body.statementDay ? Number(body.statementDay) : null,
        dueDay: body.dueDay ? Number(body.dueDay) : null,
        note: body.note ? String(body.note).trim() : null,
      },
    });
    return NextResponse.json({ record }, { status: 201 });
  } catch (error) {
    console.error("POST /api/debts error:", error);
    return NextResponse.json(
      { error: "Không thể thêm khoản công nợ / thẻ tín dụng." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const id = String(body.id || "");
    const existing = await prisma.debtRecord.findFirst({ where: { id, userId } });
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy bản ghi." }, { status: 404 });
    }

    if (body.action === "settle") {
      const paidAmount = Math.round(existing.remainingAmount);
      const updated = await prisma.debtRecord.update({
        where: { id: existing.id },
        data: { remainingAmount: 0, status: "SETTLED" },
      });

      let recordedTx = null;
      if (body.recordTransaction !== false && paidAmount > 0) {
        const wallets = await ensureUserWallets(userId);
        const wallet = resolveWalletByIdOrMethod(
          wallets,
          body.walletId ? String(body.walletId) : null,
          body.paymentMethod ? String(body.paymentMethod) : "BANK_TRANSFER"
        );
        const isIncoming = existing.kind === "LENT";
        recordedTx = await prisma.transaction.create({
          data: {
            userId,
            amount: paidAmount,
            type: isIncoming ? "INCOME" : "EXPENSE",
            description: isIncoming
              ? `Thu hồi công nợ: ${existing.title}`
              : `Tất toán ${existing.kind === "CREDIT_CARD" ? "thẻ" : "công nợ"}: ${existing.title}`,
            paymentMethod: wallet?.paymentMethod || "BANK_TRANSFER",
            walletId: wallet?.id ?? null,
            date: new Date(),
            isAllocated: false,
          },
        });
        await recalculateMonthFinance(getMonthKey(), userId);
      }

      return NextResponse.json({ record: updated, transaction: recordedTx });
    }

    if (body.action === "payPart") {
      const pay = Math.round(Number(body.amount));
      if (!Number.isFinite(pay) || pay <= 0) {
        return NextResponse.json({ error: "Số tiền thanh toán phải > 0." }, { status: 400 });
      }
      const effectivePay = Math.min(existing.remainingAmount, pay);
      const nextRem = Math.max(0, existing.remainingAmount - effectivePay);
      const updated = await prisma.debtRecord.update({
        where: { id: existing.id },
        data: {
          remainingAmount: nextRem,
          status: nextRem === 0 ? "SETTLED" : "ACTIVE",
        },
      });

      let recordedTx = null;
      if (body.recordTransaction !== false && effectivePay > 0) {
        const wallets = await ensureUserWallets(userId);
        const wallet = resolveWalletByIdOrMethod(
          wallets,
          body.walletId ? String(body.walletId) : null,
          body.paymentMethod ? String(body.paymentMethod) : "BANK_TRANSFER"
        );
        const isIncoming = existing.kind === "LENT";
        recordedTx = await prisma.transaction.create({
          data: {
            userId,
            amount: effectivePay,
            type: isIncoming ? "INCOME" : "EXPENSE",
            description: isIncoming
              ? `Thu 1 phần công nợ: ${existing.title}`
              : `Trả 1 phần công nợ: ${existing.title}`,
            paymentMethod: wallet?.paymentMethod || "BANK_TRANSFER",
            walletId: wallet?.id ?? null,
            date: new Date(),
            isAllocated: false,
          },
        });
        await recalculateMonthFinance(getMonthKey(), userId);
      }

      return NextResponse.json({ record: updated, transaction: recordedTx });
    }

    const updated = await prisma.debtRecord.update({
      where: { id: existing.id },
      data: {
        status: body.status ?? existing.status,
        remainingAmount:
          body.remainingAmount !== undefined
            ? Math.max(0, Math.round(Number(body.remainingAmount)))
            : existing.remainingAmount,
      },
    });
    return NextResponse.json({ record: updated });
  } catch (error) {
    console.error("PATCH /api/debts error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật khoản công nợ." },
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
    await prisma.debtRecord.deleteMany({ where: { id, userId } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/debts error:", error);
    return NextResponse.json(
      { error: "Không thể xóa bản ghi." },
      { status: 500 }
    );
  }
}
