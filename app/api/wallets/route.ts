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
