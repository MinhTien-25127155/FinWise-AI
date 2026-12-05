// c:/Users/PC/AppForSelf/FinWise-AI/app/api/telegram/webhook/setup/route.ts
// TypeScript / Next.js API Route / Node / FinWise AI

import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { decryptSecret, getActiveUserId } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/finance-sync";

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const profile = await getOrCreateProfile(userId);

    const botToken = (decryptSecret(profile.telegramBotToken) ?? "").trim();
    const chatId = profile.telegramChatId?.trim();
    if (!botToken || !chatId) {
      return NextResponse.json(
        { error: "Hãy lưu Bot Token và Chat ID trước khi bật Webhook 2 chiều." },
        { status: 400 }
      );
    }

    const secret =
      profile.telegramWebhookSecret?.trim() ||
      crypto.randomBytes(24).toString("hex");

    const origin = new URL(request.url).origin;
    if (!origin.startsWith("https://")) {
      return NextResponse.json(
        {
          error:
            "Telegram Webhook yêu cầu HTTPS. Hãy bấm nút này trên bản web Vercel (https://...) sau khi deploy.",
        },
        { status: 400 }
      );
    }

    const webhookUrl = `${origin}/api/telegram/webhook`;
    const res = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/setWebhook`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: webhookUrl,
          secret_token: secret,
          allowed_updates: ["message"],
        }),
      }
    );
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      return NextResponse.json(
        { error: data?.description || "Telegram từ chối thiết lập Webhook." },
        { status: 502 }
      );
    }

    await prisma.userProfile.update({
      where: { id: userId },
      data: { telegramWebhookSecret: secret },
    });

    return NextResponse.json({
      ok: true,
      webhookUrl,
    });
  } catch (error) {
    console.error("POST /api/telegram/webhook/setup error:", error);
    return NextResponse.json(
      { error: "Không thể kích hoạt Telegram Webhook." },
      { status: 500 }
    );
  }
}
