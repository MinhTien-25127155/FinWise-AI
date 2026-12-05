// c:/Users/PC/AppForSelf/FinWise-AI/app/api/telegram/webhook/route.ts
// TypeScript / Next.js API Route / Node / FinWise AI — 2-Way Telegram Bot Webhook

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { ensureSystemMethodsAndCategories } from "@/lib/seed-service";
import { calculateAllocation, resolveBucketForCategory } from "@/lib/allocation-engine";
import { parseTransactionsWithAI, scanReceiptWithAI } from "@/lib/ai-service";
import { learnRuleFromTransaction, matchLearnedRule } from "@/lib/category-learner";
import { decryptSecret } from "@/lib/auth";
import { normalizeTagsString } from "@/lib/insights-engine";
import { computeWalletBalances, ensureUserWallets } from "@/lib/wallet-service";
import { buildTelegramDigestMessage, sendTelegramMessage } from "@/lib/telegram";
import { formatVND, getMonthKey } from "@/lib/format";

interface TelegramUpdate {
  message?: {
    chat?: { id: number | string };
    text?: string;
    caption?: string;
    photo?: Array<{ file_id: string; file_size?: number }>;
  };
}

async function downloadTelegramPhoto(
  botToken: string,
  fileId: string
): Promise<{ base64: string; mimeType: string; fileName: string } | null> {
  try {
    const infoRes = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/getFile?file_id=${encodeURIComponent(fileId)}`
    );
    const info = await infoRes.json();
    const filePath: string | undefined = info?.result?.file_path;
    if (!info?.ok || !filePath) return null;

    const fileRes = await fetch(
      `https://api.telegram.org/file/bot${encodeURIComponent(botToken)}/${filePath}`
    );
    if (!fileRes.ok) return null;
    const buf = Buffer.from(await fileRes.arrayBuffer());
    const ext = filePath.split(".").pop()?.toLowerCase() || "jpg";
    const mimeType =
      ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
    return {
      base64: buf.toString("base64"),
      mimeType,
      fileName: `telegram-receipt.${ext}`,
    };
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const secret =
      request.headers.get("x-telegram-bot-api-secret-token")?.trim() ||
      new URL(request.url).searchParams.get("secret")?.trim() ||
      "";

    if (!secret) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const profile = await prisma.userProfile.findFirst({
      where: { telegramWebhookSecret: secret },
    });
    if (!profile || !profile.telegramBotToken || !profile.telegramChatId) {
      return NextResponse.json({ ok: false, error: "Profile not found" }, { status: 401 });
    }

    const update: TelegramUpdate = await request.json().catch(() => ({}));
    const msg = update.message;
    const incomingChatId = msg?.chat?.id ? String(msg.chat.id) : "";

    // Strictly verify message originates from the profile owner's own Telegram chat
    if (!incomingChatId || incomingChatId !== profile.telegramChatId.trim()) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const userId = profile.id;
    const botToken = (decryptSecret(profile.telegramBotToken) ?? "").trim();
    if (!botToken) {
      return NextResponse.json({ ok: false, error: "Invalid bot token" }, { status: 401 });
    }
    const chatId = profile.telegramChatId.trim();
    const text = (msg?.text || msg?.caption || "").trim();

    await ensureSystemMethodsAndCategories(userId);
    const monthKey = getMonthKey();

    // Command handlers
    if (text === "/start" || text === "/help") {
      await sendTelegramMessage(
        botToken,
        chatId,
        [
          "<b>FinWise AI Bot đã sẵn sàng ghi chép 2 chiều!</b>",
          "",
          "• Nhắn tự nhiên để ghi sổ: <i>ăn bún bò 50k #annhom, đổ xăng 120k, freelance 3tr</i>",
          "• Gửi <b>ảnh hóa đơn</b> trực tiếp để AI tự quét &amp; lưu chi tiêu",
          "• Gõ <code>/summary</code> để xem tổng kết tháng &amp; số dư ví hiện tại",
          "• Gõ <code>/undo</code> để hoàn tác (xóa) giao dịch vừa ghi gần nhất",
        ].join("\n")
      );
      return NextResponse.json({ ok: true });
    }

    if (text === "/undo" || text === "/xoa") {
      const latestTx = await prisma.transaction.findFirst({
        where: { userId },
        orderBy: [{ createdAt: "desc" }],
      });
      if (!latestTx) {
        await sendTelegramMessage(botToken, chatId, "Chưa có giao dịch nào để hoàn tác.");
        return NextResponse.json({ ok: true });
      }
      await prisma.transaction.delete({ where: { id: latestTx.id } });
      await recalculateMonthFinance(getMonthKey(latestTx.date), userId);
      await sendTelegramMessage(
        botToken,
        chatId,
        `↩️ Đã hoàn tác giao dịch gần nhất: <b>${formatVND(latestTx.amount)}</b> · ${latestTx.description}`
      );
      return NextResponse.json({ ok: true, undoneId: latestTx.id });
    }

    if (text === "/summary" || text === "/tongket") {
      const [digest, wallets] = await Promise.all([
        buildTelegramDigestMessage(userId),
        computeWalletBalances(userId, monthKey),
      ]);
      const walletLines = wallets
        .map((w) => `• ${w.name}: <b>${formatVND(w.currentBalance)}</b>`)
        .join("\n");
      await sendTelegramMessage(
        botToken,
        chatId,
        `${digest.text}\n\n<b>Số dư ví hiện tại:</b>\n${walletLines}`
      );
      return NextResponse.json({ ok: true });
    }

    // Load user categories, buckets, wallets & learned rules
    const [categories, activeMethod, learnedRules, userWallets] = await Promise.all([
      prisma.category.findMany({ where: { userId } }),
      profile.activeMethodId
        ? prisma.allocationMethod.findFirst({
            where: { id: profile.activeMethodId, userId },
            include: { buckets: { orderBy: { sortOrder: "asc" } } },
          })
        : prisma.allocationMethod.findFirst({
            where: { userId, code: "50_30_20" },
            include: { buckets: { orderBy: { sortOrder: "asc" } } },
          }),
      prisma.categoryRule.findMany({ where: { userId } }),
      ensureUserWallets(userId),
    ]);

    // Extract #hashtags from message and detect custom wallet mention
    const rawTagMatches = text.match(/#[^\s,;]+/g) ?? [];
    const extractedTags = normalizeTagsString(rawTagMatches.join(","));
    const cleanInputText = text.replace(/#[^\s,;]+/g, " ").replace(/\s+/g, " ").trim();
    const lowerText = cleanInputText.toLowerCase();
    const matchedWallet = userWallets.find((w) =>
      w.name.trim().length >= 2 && lowerText.includes(w.name.trim().toLowerCase())
    );

    const buckets = activeMethod?.buckets ?? [];
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const bucketMap = new Map(buckets.map((b) => [b.id, b]));

    const itemsToSave: Array<{
      amount: number;
      type: "INCOME" | "EXPENSE";
      description: string;
      categoryId: string | null;
      bucketId: string | null;
      paymentMethod: string;
      date: string;
    }> = [];

    // 1. Receipt photo upload
    if (msg?.photo && msg.photo.length > 0) {
      const bestPhoto = msg.photo[msg.photo.length - 1];
      const downloaded = await downloadTelegramPhoto(botToken, bestPhoto.file_id);
      if (downloaded) {
        const scanned = await scanReceiptWithAI(
          downloaded.base64,
          downloaded.mimeType,
          downloaded.fileName,
          categories,
          buckets,
          profile.geminiApiKey
        );
        if (scanned.item && scanned.item.amount > 0) {
          let item = scanned.item;
          const rule = matchLearnedRule(item.description, learnedRules);
          if (rule) {
            item = {
              ...item,
              categoryId: rule.categoryId && catMap.has(rule.categoryId) ? rule.categoryId : item.categoryId,
              bucketId: rule.bucketId && bucketMap.has(rule.bucketId) ? rule.bucketId : item.bucketId,
            };
          }
          itemsToSave.push(item);
        }
      }
    } else if (cleanInputText) {
      // 2. Natural Vietnamese text message
      const parsed = await parseTransactionsWithAI(
        cleanInputText,
        categories,
        buckets,
        profile.geminiApiKey
      );
      for (const rawItem of parsed.items) {
        if (rawItem.amount <= 0) continue;
        let item = rawItem;
        if (item.type === "EXPENSE") {
          const rule = matchLearnedRule(item.description, learnedRules);
          if (rule) {
            item = {
              ...item,
              categoryId: rule.categoryId && catMap.has(rule.categoryId) ? rule.categoryId : item.categoryId,
              bucketId: rule.bucketId && bucketMap.has(rule.bucketId) ? rule.bucketId : item.bucketId,
            };
          }
        }
        itemsToSave.push(item);
      }
    }

    if (itemsToSave.length === 0) {
      await sendTelegramMessage(
        botToken,
        chatId,
        "Chưa nhận diện được số tiền hợp lệ. Hãy thử nhắn: <i>ăn phở 55k, đổ xăng 100k</i> hoặc gõ <code>/summary</code>."
      );
      return NextResponse.json({ ok: true });
    }

    const savedSummary: string[] = [];
    for (const item of itemsToSave) {
      const txDate = item.date ? new Date(item.date) : new Date();
      if (item.type === "INCOME") {
        const allocs = calculateAllocation(item.amount, buckets);
        await prisma.transaction.create({
          data: {
            userId,
            amount: Math.round(item.amount),
            type: "INCOME",
            description: item.description,
            paymentMethod: matchedWallet?.paymentMethod || item.paymentMethod || "BANK_TRANSFER",
            walletId: matchedWallet?.id ?? null,
            tags: extractedTags,
            date: txDate,
            categoryId: item.categoryId,
            isAllocated: allocs.length > 0,
            allocations:
              allocs.length > 0
                ? {
                    create: allocs.map((a) => ({
                      bucketId: a.bucketId,
                      percentage: a.percentage,
                      amount: a.amount,
                    })),
                  }
                : undefined,
          },
        });
        savedSummary.push(`+ <b>${formatVND(item.amount)}</b> · ${item.description} (Thu nhập)`);
      } else {
        const cat = item.categoryId ? catMap.get(item.categoryId) : undefined;
        let resolvedBucketId = item.bucketId;
        if (!resolvedBucketId || !bucketMap.has(resolvedBucketId)) {
          resolvedBucketId = resolveBucketForCategory(cat, buckets)?.id ?? null;
        }
        await prisma.transaction.create({
          data: {
            userId,
            amount: Math.round(item.amount),
            type: "EXPENSE",
            description: item.description,
            paymentMethod: matchedWallet?.paymentMethod || item.paymentMethod || "CASH",
            walletId: matchedWallet?.id ?? null,
            tags: extractedTags,
            date: txDate,
            categoryId: item.categoryId,
            bucketId: resolvedBucketId,
          },
        });
        await learnRuleFromTransaction(userId, item.description, item.categoryId, resolvedBucketId);
        const catName = cat?.name ?? "Chi tiêu";
        savedSummary.push(`- <b>${formatVND(item.amount)}</b> · ${item.description} (${catName})`);
      }
    }

    const sync = await recalculateMonthFinance(monthKey, userId);
    await sendTelegramMessage(
      botToken,
      chatId,
      [
        `<b>Đã ghi ${itemsToSave.length} giao dịch vào FinWise AI:</b>`,
        ...savedSummary,
        "",
        `Số dư ròng tháng ${monthKey}: <b>${formatVND(sync.evaluation.netSavings)}</b>`,
      ].join("\n")
    );

    return NextResponse.json({ ok: true, count: itemsToSave.length });
  } catch (error) {
    console.error("POST /api/telegram/webhook error:", error);
    return NextResponse.json({ ok: true });
  }
}
