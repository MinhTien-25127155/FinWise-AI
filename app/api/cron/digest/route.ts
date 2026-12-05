import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { timingSafeStringEqual } from "@/lib/auth";
import { calculateAllocation } from "@/lib/allocation-engine";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { getMonthKey, getVietnamDateParts } from "@/lib/format";
import { buildTelegramDigestMessage, sendTelegramMessage } from "@/lib/telegram";

/**
 * Scheduled daily at 01:00 UTC (08:00 AM Vietnam time) via Vercel Cron.
 * 1. Auto-records due RecurringBill items that have autoPay=true.
 * 2. Sends Telegram reminders when a user has bills/credit cards due within 3 days, critical alerts, or on Mondays.
 */
export async function GET(request: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (process.env.NODE_ENV === "production" && !cronSecret) {
      return NextResponse.json(
        { error: "CRON_SECRET chưa được cấu hình trên server." },
        { status: 503 }
      );
    }
    if (cronSecret) {
      const authHeader = request.headers.get("authorization") ?? "";
      if (!timingSafeStringEqual(authHeader, `Bearer ${cronSecret}`)) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const currentMonthKey = getMonthKey();
    const vnNow = getVietnamDateParts();
    const isMondayVn = vnNow.dayOfWeek === 1;

    // 1. Auto-pay due recurring bills across all users
    const dueAutoBills = await prisma.recurringBill.findMany({
      where: {
        isActive: true,
        autoPay: true,
        dayOfMonth: { lte: vnNow.day },
        OR: [{ lastPaidMonth: null }, { lastPaidMonth: { not: currentMonthKey } }],
      },
    });

    let autoPaidCount = 0;
    const autoPaidUsers = new Set<string>();
    for (const bill of dueAutoBills) {
      const profile = await prisma.userProfile.findUnique({ where: { id: bill.userId } });
      const activeMethod = profile?.activeMethodId
        ? await prisma.allocationMethod.findFirst({
            where: { id: profile.activeMethodId, userId: bill.userId },
            include: { buckets: { orderBy: { sortOrder: "asc" } } },
          })
        : null;

      if (bill.type === "INCOME" && activeMethod) {
        const allocs = calculateAllocation(bill.amount, activeMethod.buckets);
        await prisma.transaction.create({
          data: {
            userId: bill.userId,
            amount: bill.amount,
            type: "INCOME",
            description: `${bill.name} (Tự động định kỳ)`,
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
            userId: bill.userId,
            amount: bill.amount,
            type: "EXPENSE",
            description: `${bill.name} (Tự động định kỳ)`,
            paymentMethod: bill.paymentMethod,
            walletId: bill.walletId ?? null,
            date: new Date(),
            categoryId: bill.categoryId,
            bucketId: bill.bucketId,
          },
        });
      }

      await prisma.recurringBill.update({
        where: { id: bill.id },
        data: { lastPaidMonth: currentMonthKey },
      });
      autoPaidCount += 1;
      autoPaidUsers.add(bill.userId);
    }

    for (const uid of autoPaidUsers) {
      await recalculateMonthFinance(currentMonthKey, uid);
    }

    // 2. Send Telegram daily alerts & Monday digest
    const profiles = await prisma.userProfile.findMany({
      where: {
        telegramDigestEnabled: true,
        telegramBotToken: { not: null },
        telegramChatId: { not: null },
      },
    });

    let sent = 0;
    const errors: Array<{ userId: string; error: string }> = [];

    for (const profile of profiles) {
      if (!profile.telegramBotToken || !profile.telegramChatId) continue;
      const digest = await buildTelegramDigestMessage(profile.id);
      if (
        !isMondayVn &&
        digest.dueBillsCount === 0 &&
        digest.dueCardsCount === 0 &&
        digest.alertsCount === 0
      ) {
        continue;
      }
      const res = await sendTelegramMessage(
        profile.telegramBotToken,
        profile.telegramChatId,
        digest.text
      );
      if (res.ok) {
        sent += 1;
      } else {
        errors.push({ userId: profile.id, error: res.error ?? "Unknown error" });
      }
    }

    return NextResponse.json({
      ok: true,
      autoPaidCount,
      checked: profiles.length,
      sent,
      isMondayVn,
      errors,
    });
  } catch (error) {
    console.error("GET /api/cron/digest error:", error);
    return NextResponse.json(
      { error: "Cron digest execution failed." },
      { status: 500 }
    );
  }
}
