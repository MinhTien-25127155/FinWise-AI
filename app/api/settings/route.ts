import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { getOrCreateProfile, recalculateMonthFinance } from "@/lib/finance-sync";
import { seedDatabase } from "@/lib/seed-service";
import { resolveBucketForCategory } from "@/lib/allocation-engine";
import { getMonthKey } from "@/lib/format";

export async function GET() {
  try {
    const userId = await getActiveUserId();
    const profile = await getOrCreateProfile(userId);
    const categories = await prisma.category.findMany({
      orderBy: [{ type: "asc" }, { name: "asc" }],
    });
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
      },
      categories,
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
        ? await prisma.allocationMethod.findUnique({
            where: { id: profile.activeMethodId },
            include: { buckets: true },
          })
        : null;

      const targetBucketType = body.targetBucketType || "DISCRETIONARY";
      const mapped = activeMethod
        ? resolveBucketForCategory({ targetBucketType }, activeMethod.buckets)
        : undefined;

      const created = await prisma.category.create({
        data: {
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
      await prisma.category.delete({ where: { id: body.categoryId } });
      return NextResponse.json({ deleted: true });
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
      updateData.geminiApiKey = body.geminiApiKey ? String(body.geminiApiKey).trim() : null;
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
