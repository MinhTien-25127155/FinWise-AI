import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { computeWalletBalances, ensureUserWallets } from "@/lib/wallet-service";
import { getMonthKey } from "@/lib/format";

export async function GET(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const { searchParams } = new URL(request.url);
    const monthKey = searchParams.get("month") || getMonthKey();
    const wallets = await computeWalletBalances(userId, monthKey);
    return NextResponse.json({ wallets });
  } catch (error) {
    console.error("GET /api/wallets error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách ví." },
      { status: 500 }
    );
  }
}

const VALID_WALLET_METHODS = new Set([
  "BANK_TRANSFER",
  "CASH",
  "E_WALLET",
  "CREDIT_CARD",
]);

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const existing = await ensureUserWallets(userId);
    const body = await request.json();

    const name = String(body.name || "").trim().slice(0, 40);
    const paymentMethod = String(body.paymentMethod || "BANK_TRANSFER");
    const initialBalance = Math.round(Number(body.initialBalance) || 0);
    const color = String(body.color || "#0D9488");
    const icon = String(
      body.icon ||
        (paymentMethod === "CASH"
          ? "Banknote"
          : paymentMethod === "E_WALLET"
            ? "Smartphone"
            : paymentMethod === "CREDIT_CARD"
              ? "CreditCard"
              : "Landmark")
    );

    if (!name) {
      return NextResponse.json({ error: "Vui lòng nhập tên ví." }, { status: 400 });
    }
    if (!VALID_WALLET_METHODS.has(paymentMethod)) {
      return NextResponse.json({ error: "Loại ví không hợp lệ." }, { status: 400 });
    }

    await prisma.walletAccount.create({
      data: {
        userId,
        name,
        paymentMethod,
        initialBalance: Number.isFinite(initialBalance) ? initialBalance : 0,
        color,
        icon,
        sortOrder: existing.length + 1,
      },
    });

    const wallets = await computeWalletBalances(userId);
    return NextResponse.json({ wallets }, { status: 201 });
  } catch (error) {
    console.error("POST /api/wallets error:", error);
    return NextResponse.json(
      { error: "Không thể tạo ví mới." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Thiếu ID ví." }, { status: 400 });
    }

    const all = await prisma.walletAccount.findMany({ where: { userId } });
    if (all.length <= 1) {
      return NextResponse.json(
        { error: "Cần giữ lại ít nhất 1 ví để ghi chép giao dịch." },
        { status: 400 }
      );
    }

    await prisma.walletAccount.deleteMany({ where: { id, userId } });
    const wallets = await computeWalletBalances(userId);
    return NextResponse.json({ deleted: true, wallets });
  } catch (error) {
    console.error("DELETE /api/wallets error:", error);
    return NextResponse.json(
      { error: "Không thể xóa ví." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    await ensureUserWallets(userId);
    const body = await request.json();
    const id = String(body.id || "");
    if (!id) {
      return NextResponse.json({ error: "Thiếu ID ví." }, { status: 400 });
    }

    const existing = await prisma.walletAccount.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy ví." }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const n = String(body.name).trim();
      if (n) data.name = n.slice(0, 40);
    }
    if (body.initialBalance !== undefined) {
      const bal = Math.round(Number(body.initialBalance));
      if (Number.isFinite(bal)) data.initialBalance = bal;
    }

    await prisma.walletAccount.update({
      where: { id: existing.id },
      data,
    });

    const wallets = await computeWalletBalances(userId);
    return NextResponse.json({ wallets });
  } catch (error) {
    console.error("PATCH /api/wallets error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật ví." },
      { status: 500 }
    );
  }
}
