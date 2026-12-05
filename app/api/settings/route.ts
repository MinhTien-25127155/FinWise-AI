import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  encryptSecret,
  getActiveUserId,
  hashPassword,
  resetRateLimit,
  verifyPassword,
} from "@/lib/auth";
import { getOrCreateProfile, recalculateMonthFinance } from "@/lib/finance-sync";
import { ensureSystemMethodsAndCategories, seedDatabase } from "@/lib/seed-service";
import { computeWalletBalances } from "@/lib/wallet-service";
import { resolveBucketForCategory } from "@/lib/allocation-engine";
import { getMonthKey } from "@/lib/format";

export async function GET() {
  try {
    const userId = await getActiveUserId();
    await ensureSystemMethodsAndCategories(userId);
    const profile = await getOrCreateProfile(userId);
    const [categories, wallets, rules, buckets] = await Promise.all([
      prisma.category.findMany({
        where: { userId },
        orderBy: [{ type: "asc" }, { name: "asc" }],
      }),
      computeWalletBalances(userId),
      prisma.categoryRule.findMany({
        where: { userId },
        orderBy: [{ hitCount: "desc" }, { updatedAt: "desc" }],
        take: 40,
      }),
      prisma.bucket.findMany({
        where: { method: { userId } },
        select: { id: true, name: true },
      }),
    ]);

    const catNameMap = new Map(categories.map((c) => [c.id, c.name]));
    const bucketNameMap = new Map(buckets.map((b) => [b.id, b.name]));

    return NextResponse.json({
      profile: {
        id: profile.id,
        name: profile.name,
        currency: profile.currency,
        monthlyIncomeGoal: profile.monthlyIncomeGoal,
        minSavingsRatePercent: profile.minSavingsRatePercent,
        activeMethodId: profile.activeMethodId,
        hasCustomApiKey: Boolean(profile.geminiApiKey?.trim()),
        envHasApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
        telegramChatId: profile.telegramChatId ?? "",
        hasTelegramToken: Boolean(profile.telegramBotToken?.trim()),
        telegramDigestEnabled: profile.telegramDigestEnabled,
        hasTelegramWebhook: Boolean(profile.telegramWebhookSecret?.trim()),
        hasAppPin: Boolean(profile.appPinHash?.trim()),
        appPinLength: profile.appPinLength || 4,
      },
      categories,
      wallets,
      learnedRules: rules.map((r) => ({
        id: r.id,
        keyword: r.keyword,
        categoryId: r.categoryId,
        categoryName: r.categoryId ? catNameMap.get(r.categoryId) ?? null : null,
        bucketId: r.bucketId,
        bucketName: r.bucketId ? bucketNameMap.get(r.bucketId) ?? null : null,
        hitCount: r.hitCount,
      })),
    });
  } catch (error) {
    console.error("GET /api/settings error:", error);
    return NextResponse.json(
      { error: "Không thể tải cài đặt." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();

    if (body.action === "createCategory") {
      const profile = await getOrCreateProfile(userId);
      const activeMethod = profile.activeMethodId
        ? await prisma.allocationMethod.findFirst({
            where: { id: profile.activeMethodId, userId },
            include: { buckets: true },
          })
        : null;

      const targetBucketType = body.targetBucketType || "DISCRETIONARY";
      const mapped = activeMethod
        ? resolveBucketForCategory({ targetBucketType }, activeMethod.buckets)
        : undefined;

      const created = await prisma.category.create({
        data: {
          userId,
          name: String(body.name || "Danh mục mới").trim(),
          type: body.type === "INCOME" ? "INCOME" : "EXPENSE",
          icon: body.icon || "Tag",
          color: body.color || "#2563EB",
          targetBucketType,
          defaultBucketId: mapped?.id ?? null,
        },
      });
      return NextResponse.json({ category: created }, { status: 201 });
    }

    if (body.action === "deleteCategory" && body.categoryId) {
      await prisma.category.deleteMany({
        where: { id: String(body.categoryId), userId },
      });
      return NextResponse.json({ deleted: true });
    }

    if (body.action === "deleteRule" && body.ruleId) {
      await prisma.categoryRule.deleteMany({
        where: { id: String(body.ruleId), userId },
      });
      return NextResponse.json({ deleted: true });
    }

    if (body.action === "setPin") {
      const pin = String(body.pin || "").trim();
      if (!/^\d{4,6}$/.test(pin)) {
        return NextResponse.json(
          { error: "Mã PIN phải gồm 4 đến 6 chữ số." },
          { status: 400 }
        );
      }
      await prisma.userProfile.update({
        where: { id: userId },
        data: { appPinHash: hashPassword(pin), appPinLength: pin.length },
      });
      resetRateLimit(`pin:${userId}`);
      return NextResponse.json({ ok: true, hasAppPin: true, appPinLength: pin.length });
    }

    if (body.action === "removePin") {
      await prisma.userProfile.update({
        where: { id: userId },
        data: { appPinHash: null, appPinLength: 4 },
      });
      resetRateLimit(`pin:${userId}`);
      return NextResponse.json({ ok: true, hasAppPin: false, appPinLength: 4 });
    }

    if (body.action === "verifyPin") {
      const rateKey = `pin:${userId}`;
      const rate = checkRateLimit(rateKey, 5, 5 * 60 * 1000);
      if (!rate.allowed) {
        return NextResponse.json(
          {
            valid: false,
            error: `Nhập sai PIN quá 5 lần. Vui lòng thử lại sau ${rate.retryAfterSec} giây.`,
          },
          { status: 429 }
        );
      }
      const pin = String(body.pin || "").trim();
      const profile = await getOrCreateProfile(userId);
      if (!profile.appPinHash) {
        resetRateLimit(rateKey);
        return NextResponse.json({ valid: true });
      }
      const valid = verifyPassword(pin, profile.appPinHash);
      if (valid) resetRateLimit(rateKey);
      return NextResponse.json({ valid }, { status: valid ? 200 : 401 });
    }

    const updateData: Record<string, unknown> = {};
    if (body.name !== undefined) updateData.name = String(body.name).trim();
    if (body.monthlyIncomeGoal !== undefined) {
      updateData.monthlyIncomeGoal = Math.max(0, Number(body.monthlyIncomeGoal));
    }
    if (body.minSavingsRatePercent !== undefined) {
      updateData.minSavingsRatePercent = Math.min(
        90,
        Math.max(1, Number(body.minSavingsRatePercent))
      );
    }
    if (body.geminiApiKey !== undefined) {
      updateData.geminiApiKey = encryptSecret(
        body.geminiApiKey ? String(body.geminiApiKey) : null
      );
    }
    if (body.telegramBotToken !== undefined) {
      updateData.telegramBotToken = encryptSecret(
        body.telegramBotToken ? String(body.telegramBotToken) : null
      );
    }
    if (body.telegramChatId !== undefined) {
      updateData.telegramChatId = body.telegramChatId
        ? String(body.telegramChatId).trim()
        : null;
    }
    if (body.telegramDigestEnabled !== undefined) {
      updateData.telegramDigestEnabled = Boolean(body.telegramDigestEnabled);
    }

    const updated = await prisma.userProfile.update({
      where: { id: userId },
      data: updateData,
    });

    await recalculateMonthFinance(getMonthKey(), userId);

    return NextResponse.json({
      profile: {
        id: updated.id,
        name: updated.name,
        currency: updated.currency,
        monthlyIncomeGoal: updated.monthlyIncomeGoal,
        minSavingsRatePercent: updated.minSavingsRatePercent,
        activeMethodId: updated.activeMethodId,
        hasCustomApiKey: Boolean(updated.geminiApiKey?.trim()),
        envHasApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
        telegramChatId: updated.telegramChatId ?? "",
        hasTelegramToken: Boolean(updated.telegramBotToken?.trim()),
        telegramDigestEnabled: updated.telegramDigestEnabled,
        hasTelegramWebhook: Boolean(updated.telegramWebhookSecret?.trim()),
        hasAppPin: Boolean(updated.appPinHash?.trim()),
        appPinLength: updated.appPinLength || 4,
      },
    });
  } catch (error) {
    console.error("PATCH /api/settings error:", error);
    return NextResponse.json(
      { error: "Không thể lưu cài đặt." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    if (body.action === "seedDemo") {
      const result = await seedDatabase({ reset: true, userId });
      return NextResponse.json({ ok: true, result });
    }

    if (body.action === "clearData") {
      await prisma.alert.deleteMany({ where: { userId } });
      await prisma.transaction.deleteMany({ where: { userId } });
      await recalculateMonthFinance(getMonthKey(), userId);
      return NextResponse.json({ ok: true, cleared: true });
    }

    return NextResponse.json({ error: "Hành động không hợp lệ." }, { status: 400 });
  } catch (error) {
    console.error("POST /api/settings error:", error);
    return NextResponse.json(
      { error: "Không thể thực hiện thao tác dữ liệu." },
      { status: 500 }
    );
  }
}
