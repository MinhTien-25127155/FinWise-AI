import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { getOrCreateProfile, recalculateMonthFinance } from "@/lib/finance-sync";
import { ensureUserWallets, resolveWalletByIdOrMethod } from "@/lib/wallet-service";
import { getMonthKey } from "@/lib/format";

export async function GET() {
  try {
    const userId = await getActiveUserId();
    const goals = await prisma.savingsGoal.findMany({
      where: { userId },
      orderBy: [{ isEmergencyFund: "desc" }, { createdAt: "desc" }],
    });

    const enriched = goals.map((g) => {
      const remaining = Math.max(0, g.targetAmount - g.currentAmount);
      const progressPct =
        g.targetAmount > 0
          ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100))
          : 0;
      const monthsRemaining =
        remaining === 0
          ? 0
          : g.monthlyContribution > 0
            ? Math.ceil(remaining / g.monthlyContribution)
            : null;
      let projectedCompletionMonth: string | null = null;
      if (monthsRemaining !== null) {
        const d = new Date();
        d.setMonth(d.getMonth() + monthsRemaining);
        projectedCompletionMonth = `T${d.getMonth() + 1}/${d.getFullYear()}`;
      }
      return {
        ...g,
        remaining,
        progressPct,
        monthsRemaining,
        projectedCompletionMonth,
      };
    });

    return NextResponse.json({ goals: enriched });
  } catch (error) {
    console.error("GET /api/goals error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách mục tiêu tiết kiệm." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const targetAmount = Math.round(Number(body.targetAmount));
    if (!body.name || !Number.isFinite(targetAmount) || targetAmount <= 0) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên mục tiêu và số tiền mục tiêu hợp lệ." },
        { status: 400 }
      );
    }

    const goal = await prisma.savingsGoal.create({
      data: {
        userId,
        name: String(body.name).trim(),
        targetAmount,
        currentAmount: Math.max(0, Math.round(Number(body.currentAmount) || 0)),
        monthlyContribution: Math.max(
          0,
          Math.round(Number(body.monthlyContribution) || 1000000)
        ),
        deadline: body.deadline ? new Date(body.deadline) : null,
        color: body.color || "#10B981",
        icon: body.icon || "Target",
        isEmergencyFund: Boolean(body.isEmergencyFund),
      },
    });
    return NextResponse.json({ goal }, { status: 201 });
  } catch (error) {
    console.error("POST /api/goals error:", error);
    return NextResponse.json(
      { error: "Không thể tạo mục tiêu tiết kiệm." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const id = String(body.id || "");
    const goal = await prisma.savingsGoal.findFirst({ where: { id, userId } });
    if (!goal) {
      return NextResponse.json({ error: "Không tìm thấy mục tiêu." }, { status: 404 });
    }

    if (body.action === "contribute") {
      const addAmount = Math.round(Number(body.amount));
      if (!Number.isFinite(addAmount) || addAmount <= 0) {
        return NextResponse.json({ error: "Số tiền nạp phải > 0." }, { status: 400 });
      }
      const updated = await prisma.savingsGoal.update({
        where: { id: goal.id },
        data: { currentAmount: goal.currentAmount + addAmount },
      });

      let recordedTx = null;
      if (body.recordTransaction !== false) {
        const [wallets, profile, savingsCat] = await Promise.all([
          ensureUserWallets(userId),
          getOrCreateProfile(userId),
          prisma.category.findFirst({
            where: { userId, targetBucketType: "SAVINGS" },
          }),
        ]);
        const wallet = resolveWalletByIdOrMethod(
          wallets,
          body.walletId ? String(body.walletId) : null,
          body.paymentMethod ? String(body.paymentMethod) : "BANK_TRANSFER"
        );
        const savingsBucket = profile.activeMethodId
          ? await prisma.bucket.findFirst({
              where: {
                methodId: profile.activeMethodId,
                bucketType: { in: ["SAVINGS", "INVESTMENT"] },
              },
            })
          : null;

        recordedTx = await prisma.transaction.create({
          data: {
            userId,
            amount: addAmount,
            type: "EXPENSE",
            description: `Nạp quỹ mục tiêu: ${goal.name}`,
            paymentMethod: wallet?.paymentMethod || "BANK_TRANSFER",
            walletId: wallet?.id ?? null,
            categoryId: savingsCat?.id ?? null,
            bucketId: savingsBucket?.id ?? null,
            date: new Date(),
          },
        });
        await recalculateMonthFinance(getMonthKey(), userId);
      }

      return NextResponse.json({ goal: updated, transaction: recordedTx });
    }

    const updated = await prisma.savingsGoal.update({
      where: { id: goal.id },
      data: {
        name: body.name !== undefined ? String(body.name).trim() : goal.name,
        targetAmount:
          body.targetAmount !== undefined
            ? Math.round(Number(body.targetAmount))
            : goal.targetAmount,
        monthlyContribution:
          body.monthlyContribution !== undefined
            ? Math.round(Number(body.monthlyContribution))
            : goal.monthlyContribution,
      },
    });
    return NextResponse.json({ goal: updated });
  } catch (error) {
    console.error("PATCH /api/goals error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật mục tiêu." },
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
    await prisma.savingsGoal.deleteMany({ where: { id, userId } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/goals error:", error);
    return NextResponse.json(
      { error: "Không thể xóa mục tiêu." },
      { status: 500 }
    );
  }
}
