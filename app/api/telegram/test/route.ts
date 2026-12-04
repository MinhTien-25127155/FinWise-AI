import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { buildTelegramDigestMessage, sendTelegramMessage } from "@/lib/telegram";

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json().catch(() => ({}));
    const profile = await prisma.userProfile.findUnique({ where: { id: userId } });

    const botToken =
      String(body.telegramBotToken || "").trim() ||
      profile?.telegramBotToken?.trim() ||
      "";
    const chatId =
      String(body.telegramChatId || "").trim() ||
      profile?.telegramChatId?.trim() ||
      "";

    if (!botToken || !chatId) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ Telegram Bot Token và Chat ID trước khi gửi thử." },
        { status: 400 }
      );
    }

    const digest = await buildTelegramDigestMessage(userId);
    const result = await sendTelegramMessage(botToken, chatId, digest.text);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      dueBillsCount: digest.dueBillsCount,
      alertsCount: digest.alertsCount,
    });
  } catch (error) {
    console.error("POST /api/telegram/test error:", error);
    return NextResponse.json(
      { error: "Không thể gửi tin nhắn thử tới Telegram." },
      { status: 500 }
    );
  }
}
