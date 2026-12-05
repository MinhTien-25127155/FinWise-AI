// c:/Users/PC/AppForSelf/FinWise-AI/app/api/wallets/transfer/route.ts
// TypeScript / Next.js API Route / Node / FinWise AI

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { computeWalletBalances, ensureUserWallets } from "@/lib/wallet-service";
import { PAYMENT_METHOD_LABELS } from "@/lib/format";

const VALID_METHODS = new Set(["BANK_TRANSFER", "CASH", "E_WALLET", "CREDIT_CARD"]);

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const userWallets = await ensureUserWallets(userId);

    const fromWallet = body.fromWalletId
      ? userWallets.find((w) => w.id === String(body.fromWalletId))
      : undefined;
    const toWallet = body.toWalletId
      ? userWallets.find((w) => w.id === String(body.toWalletId))
      : undefined;

    const fromPaymentMethod =
      fromWallet?.paymentMethod || String(body.fromPaymentMethod || "");
    const toPaymentMethod =
      toWallet?.paymentMethod || String(body.toPaymentMethod || "");
    const amount = Math.round(Number(body.amount));
    const customDesc = String(body.description || "").trim();

    const sameWallet =
      fromWallet && toWallet
        ? fromWallet.id === toWallet.id
        : fromPaymentMethod === toPaymentMethod;

    if (
      !VALID_METHODS.has(fromPaymentMethod) ||
      !VALID_METHODS.has(toPaymentMethod) ||
      sameWallet
    ) {
      return NextResponse.json(
        { error: "Vui lòng chọn 2 ví khác nhau để chuyển tiền." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Số tiền chuyển phải lớn hơn 0." },
        { status: 400 }
      );
    }

    const fromLabel =
      fromWallet?.name || PAYMENT_METHOD_LABELS[fromPaymentMethod] || fromPaymentMethod;
    const toLabel =
      toWallet?.name || PAYMENT_METHOD_LABELS[toPaymentMethod] || toPaymentMethod;
    const description =
      customDesc || `Chuyển ví (${fromLabel} → ${toLabel})`;

    const tx = await prisma.transaction.create({
      data: {
        userId,
        amount,
        type: "TRANSFER",
        description,
        paymentMethod: fromPaymentMethod,
        toPaymentMethod,
        walletId: fromWallet?.id ?? null,
        toWalletId: toWallet?.id ?? null,
        date: body.date ? new Date(body.date) : new Date(),
      },
    });

    const wallets = await computeWalletBalances(userId);
    return NextResponse.json({ transaction: tx, wallets }, { status: 201 });
  } catch (error) {
    console.error("POST /api/wallets/transfer error:", error);
    return NextResponse.json(
      { error: "Không thể chuyển tiền giữa các ví." },
      { status: 500 }
    );
  }
}
