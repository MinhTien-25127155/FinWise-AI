import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { getMonthKey, getVietnamDateString } from "@/lib/format";

export async function GET() {
  try {
    const userId = await getActiveUserId();

    const [
      profile,
      categories,
      customMethod,
      wallets,
      categoryRules,
      quickTemplates,
      transactions,
      recurringBills,
      savingsGoals,
      debtRecords,
      chatMessages,
    ] = await Promise.all([
      prisma.userProfile.findUnique({ where: { id: userId } }),
      prisma.category.findMany({ where: { userId } }),
      prisma.allocationMethod.findUnique({
        where: { userId_code: { userId, code: "CUSTOM" } },
        include: { buckets: { orderBy: { sortOrder: "asc" } } },
      }),
      prisma.walletAccount.findMany({
        where: { userId },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      }),
      prisma.categoryRule.findMany({ where: { userId } }),
      prisma.quickTemplate.findMany({
        where: { userId },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.transaction.findMany({
        where: { userId },
        include: { allocations: true },
        orderBy: { date: "desc" },
      }),
      prisma.recurringBill.findMany({ where: { userId } }),
      prisma.savingsGoal.findMany({ where: { userId } }),
      prisma.debtRecord.findMany({ where: { userId } }),
      prisma.chatMessage.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    const backupPayload = {
      version: "2.1",
      exportedAt: new Date().toISOString(),
      app: "FinWise AI",
      profile: profile
        ? {
            name: profile.name,
            currency: profile.currency,
            monthlyIncomeGoal: profile.monthlyIncomeGoal,
            minSavingsRatePercent: profile.minSavingsRatePercent,
            activeMethodId: profile.activeMethodId,
          }
        : null,
      customBuckets: customMethod?.buckets ?? [],
      wallets,
      categoryRules,
      quickTemplates,
      categories,
      transactions,
      recurringBills,
      savingsGoals,
      debtRecords,
      chatMessages,
    };

    const today = getVietnamDateString();
    return new NextResponse(JSON.stringify(backupPayload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="finwise-backup-${today}.json"`,
      },
    });
  } catch (error) {
    console.error("GET /api/backup error:", error);
    return NextResponse.json(
      { error: "Không thể xuất tệp sao lưu JSON." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const payload = await request.json();

    if (!payload || payload.app !== "FinWise AI" || !Array.isArray(payload.transactions)) {
      return NextResponse.json(
        { error: "Tệp JSON sao lưu không đúng định dạng FinWise AI." },
        { status: 400 }
      );
    }

    const restoredCounts = await prisma.$transaction(
      async (txClient) => {
        await txClient.chatMessage.deleteMany({ where: { userId } });
        await txClient.recurringBill.deleteMany({ where: { userId } });
        await txClient.savingsGoal.deleteMany({ where: { userId } });
        await txClient.debtRecord.deleteMany({ where: { userId } });
        await txClient.alert.deleteMany({ where: { userId } });
        await txClient.transaction.deleteMany({ where: { userId } });
        if (Array.isArray(payload.wallets) && payload.wallets.length > 0) {
          await txClient.walletAccount.deleteMany({ where: { userId } });
        }
        if (Array.isArray(payload.categoryRules)) {
          await txClient.categoryRule.deleteMany({ where: { userId } });
        }
        if (Array.isArray(payload.quickTemplates)) {
          await txClient.quickTemplate.deleteMany({ where: { userId } });
        }

        if (payload.profile) {
          await txClient.userProfile.upsert({
            where: { id: userId },
            create: {
              id: userId,
              name: payload.profile.name || "Người dùng",
              currency: payload.profile.currency || "VND",
              monthlyIncomeGoal: Number(payload.profile.monthlyIncomeGoal) || 25000000,
              minSavingsRatePercent: Number(payload.profile.minSavingsRatePercent) || 20,
            },
            update: {
              name: payload.profile.name || "Người dùng",
              monthlyIncomeGoal: Number(payload.profile.monthlyIncomeGoal) || 25000000,
              minSavingsRatePercent: Number(payload.profile.minSavingsRatePercent) || 20,
            },
          });
        }

        const walletIdMap = new Map<string, string>();
        let restoredWallets = 0;
        if (Array.isArray(payload.wallets) && payload.wallets.length > 0) {
          for (let i = 0; i < payload.wallets.length; i++) {
            const w = payload.wallets[i];
            const createdW = await txClient.walletAccount.create({
              data: {
                userId,
                name: String(w.name || "Ví"),
                paymentMethod: String(w.paymentMethod || "BANK_TRANSFER"),
                initialBalance: Math.round(Number(w.initialBalance) || 0),
                color: w.color || "#0D9488",
                icon: w.icon || "Wallet",
                sortOrder: Number.isFinite(Number(w.sortOrder)) ? Number(w.sortOrder) : i + 1,
              },
            });
            if (w.id) walletIdMap.set(String(w.id), createdW.id);
            restoredWallets += 1;
          }
        }

        const validCatIds = new Set(
          (await txClient.category.findMany({ where: { userId }, select: { id: true } })).map(
            (c) => c.id
          )
        );
        const validBucketIds = new Set(
          (
            await txClient.bucket.findMany({
              where: { method: { userId } },
              select: { id: true },
            })
          ).map((b) => b.id)
        );

        let restoredTx = 0;
        for (const tx of payload.transactions) {
          await txClient.transaction.create({
            data: {
              userId,
              amount: Math.round(Number(tx.amount) || 0),
              type: tx.type || "EXPENSE",
              description: String(tx.description || "Giao dịch"),
              note: tx.note ?? null,
              paymentMethod: tx.paymentMethod || "BANK_TRANSFER",
              toPaymentMethod: tx.toPaymentMethod ?? null,
              walletId: tx.walletId ? walletIdMap.get(String(tx.walletId)) ?? null : null,
              toWalletId: tx.toWalletId ? walletIdMap.get(String(tx.toWalletId)) ?? null : null,
              tags: tx.tags ?? null,
              date: tx.date ? new Date(tx.date) : new Date(),
              categoryId: tx.categoryId && validCatIds.has(tx.categoryId) ? tx.categoryId : null,
              bucketId: tx.bucketId && validBucketIds.has(tx.bucketId) ? tx.bucketId : null,
              toBucketId: tx.toBucketId && validBucketIds.has(tx.toBucketId) ? tx.toBucketId : null,
              isAllocated: Boolean(tx.isAllocated),
            },
          });
          restoredTx += 1;
        }

        if (Array.isArray(payload.categoryRules)) {
          for (const r of payload.categoryRules) {
            const kw = String(r.keyword || "").trim();
            if (!kw) continue;
            await txClient.categoryRule.upsert({
              where: { userId_keyword: { userId, keyword: kw } },
              create: {
                userId,
                keyword: kw,
                categoryId: r.categoryId && validCatIds.has(r.categoryId) ? r.categoryId : null,
                bucketId: r.bucketId && validBucketIds.has(r.bucketId) ? r.bucketId : null,
                hitCount: Math.max(1, Number(r.hitCount) || 1),
              },
              update: {
                categoryId: r.categoryId && validCatIds.has(r.categoryId) ? r.categoryId : null,
                bucketId: r.bucketId && validBucketIds.has(r.bucketId) ? r.bucketId : null,
                hitCount: Math.max(1, Number(r.hitCount) || 1),
              },
            });
          }
        }

        if (Array.isArray(payload.quickTemplates)) {
          for (let i = 0; i < payload.quickTemplates.length; i++) {
            const tpl = payload.quickTemplates[i];
            await txClient.quickTemplate.create({
              data: {
                userId,
                name: String(tpl.name || "Mẫu nhanh"),
                amount: Math.round(Number(tpl.amount) || 0),
                type: tpl.type === "INCOME" ? "INCOME" : "EXPENSE",
                categoryId:
                  tpl.categoryId && validCatIds.has(tpl.categoryId) ? tpl.categoryId : null,
                bucketId:
                  tpl.bucketId && validBucketIds.has(tpl.bucketId) ? tpl.bucketId : null,
                paymentMethod: tpl.paymentMethod || "BANK_TRANSFER",
                icon: tpl.icon || "Sparkles",
                color: tpl.color || "#0D9488",
                sortOrder: Number.isFinite(Number(tpl.sortOrder)) ? Number(tpl.sortOrder) : i + 1,
              },
            });
          }
        }

        if (Array.isArray(payload.recurringBills)) {
          for (const b of payload.recurringBills) {
            await txClient.recurringBill.create({
              data: {
                userId,
                name: String(b.name || "Hóa đơn"),
                amount: Math.round(Number(b.amount) || 0),
                type: b.type === "INCOME" ? "INCOME" : "EXPENSE",
                dayOfMonth: Number(b.dayOfMonth) || 1,
                paymentMethod: b.paymentMethod || "BANK_TRANSFER",
                walletId: b.walletId ? walletIdMap.get(String(b.walletId)) ?? null : null,
                categoryId: b.categoryId && validCatIds.has(b.categoryId) ? b.categoryId : null,
                bucketId: b.bucketId && validBucketIds.has(b.bucketId) ? b.bucketId : null,
                lastPaidMonth: b.lastPaidMonth ?? null,
                isActive: b.isActive !== false,
                autoPay: Boolean(b.autoPay),
                note: b.note ?? null,
              },
            });
          }
        }

        if (Array.isArray(payload.savingsGoals)) {
          for (const g of payload.savingsGoals) {
            await txClient.savingsGoal.create({
              data: {
                userId,
                name: String(g.name || "Mục tiêu"),
                targetAmount: Math.round(Number(g.targetAmount) || 0),
                currentAmount: Math.round(Number(g.currentAmount) || 0),
                monthlyContribution: Math.round(Number(g.monthlyContribution) || 0),
                deadline: g.deadline ? new Date(g.deadline) : null,
                color: g.color || "#10B981",
                icon: g.icon || "Target",
                isEmergencyFund: Boolean(g.isEmergencyFund),
              },
            });
          }
        }

        if (Array.isArray(payload.debtRecords)) {
          for (const d of payload.debtRecords) {
            await txClient.debtRecord.create({
              data: {
                userId,
                kind: d.kind || "LENT",
                title: String(d.title || "Khoản công nợ"),
                counterparty: d.counterparty ?? null,
                totalAmount: Math.round(Number(d.totalAmount) || 0),
                remainingAmount: Math.round(Number(d.remainingAmount) || 0),
                monthlyPayment: Math.round(Number(d.monthlyPayment) || 0),
                statementDay: d.statementDay ?? null,
                dueDay: d.dueDay ?? null,
                status: d.status || "ACTIVE",
                note: d.note ?? null,
              },
            });
          }
        }

        if (Array.isArray(payload.chatMessages)) {
          for (const m of payload.chatMessages.slice(-100)) {
            await txClient.chatMessage.create({
              data: {
                userId,
                role: m.role === "assistant" ? "assistant" : "user",
                content: String(m.content || ""),
                mode: m.mode ?? null,
              },
            });
          }
        }

        return {
          transactions: restoredTx,
          wallets: restoredWallets,
          recurringBills: payload.recurringBills?.length ?? 0,
          savingsGoals: payload.savingsGoals?.length ?? 0,
          debtRecords: payload.debtRecords?.length ?? 0,
        };
      },
      { timeout: 30000 }
    );

    await recalculateMonthFinance(getMonthKey(), userId);

    return NextResponse.json({
      ok: true,
      restored: restoredCounts,
    });
  } catch (error) {
    console.error("POST /api/backup error:", error);
    return NextResponse.json(
      { error: "Không thể khôi phục từ tệp JSON." },
      { status: 500 }
    );
  }
}
