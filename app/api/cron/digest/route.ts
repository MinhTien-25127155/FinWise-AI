import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildTelegramDigestMessage, sendTelegramMessage } from "@/lib/telegram";

/**
 * Scheduled daily at 01:00 UTC (08:00 AM Vietnam time) via Vercel Cron.
 * Sends Telegram reminders when a user has bills due within 3 days, critical alerts, or on Mondays (weekly summary).
 */
export async function GET(request: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (cronSecret) {
      const authHeader = request.headers.get("authorization");
      if (authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const profiles = await prisma.userProfile.findMany({
      where: {
        telegramDigestEnabled: true,
        telegramBotToken: { not: null },
        telegramChatId: { not: null },
      },
    });

    const isMondayVn = new Date(Date.now() + 7 * 60 * 60 * 1000).getUTCDay() === 1;
    let sent = 0;
    const errors: Array<{ userId: string; error: string }> = [];

    for (const profile of profiles) {
      if (!profile.telegramBotToken || !profile.telegramChatId) continue;
      const digest = await buildTelegramDigestMessage(profile.id);
      if (!isMondayVn && digest.dueBillsCount === 0 && digest.alertsCount === 0) {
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
