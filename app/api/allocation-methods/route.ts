import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance, getOrCreateProfile } from "@/lib/finance-sync";
import { ensureSystemMethodsAndCategories } from "@/lib/seed-service";
import {
  resolveBucketForCategory,
  validatePercentages,
} from "@/lib/allocation-engine";
import { getMonthKey } from "@/lib/format";

export async function GET() {
  try {
    const userId = await getActiveUserId();
    await ensureSystemMethodsAndCategories(userId);
    const profile = await getOrCreateProfile(userId);
    const methods = await prisma.allocationMethod.findMany({
      where: { userId },
      include: { buckets: { orderBy: { sortOrder: "asc" } } },
      orderBy: { isSystem: "desc" },
    });
    return NextResponse.json({
      activeMethodId: profile.activeMethodId,
      methods,
    });
  } catch (error) {
    console.error("GET /api/allocation-methods error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách phương pháp phân bổ." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    await ensureSystemMethodsAndCategories(userId);
    const body = await request.json();
    const methodId = body.methodId as string | undefined;
    const code = body.code as string | undefined;

    const method = methodId
      ? await prisma.allocationMethod.findFirst({
          where: { id: methodId, userId },
          include: { buckets: { orderBy: { sortOrder: "asc" } } },
        })
      : code
        ? await prisma.allocationMethod.findUnique({
            where: { userId_code: { userId, code } },
            include: { buckets: { orderBy: { sortOrder: "asc" } } },
          })
        : null;

    if (!method) {
      return NextResponse.json(
        { error: "Không tìm thấy phương pháp phân bổ." },
        { status: 404 }
      );
    }

    await prisma.userProfile.update({
      where: { id: userId },
      data: { activeMethodId: method.id },
    });

    // Remap categories' defaultBucketId to the newly active method's buckets
    const categories = await prisma.category.findMany({
      where: { userId, type: "EXPENSE" },
    });
    await prisma.$transaction(
      categories.map((cat) => {
        const mappedBucket = resolveBucketForCategory(
          {
            targetBucketType: cat.targetBucketType,
            preferredBucketCode: cat.preferredBucketCode,
          },
          method.buckets
        );
        return prisma.category.update({
          where: { id: cat.id },
          data: { defaultBucketId: mappedBucket?.id ?? null },
        });
      })
    );

    const sync = await recalculateMonthFinance(getMonthKey(), userId);

    return NextResponse.json({
      activeMethod: sync.activeMethod,
      alerts: sync.alerts,
      evaluation: sync.evaluation,
    });
  } catch (error) {
    console.error("POST /api/allocation-methods error:", error);
    return NextResponse.json(
      { error: "Không thể chuyển đổi phương pháp phân bổ." },
      { status: 500 }
    );
  }
}

interface CustomBucketPayload {
  id?: string;
  name: string;
  code?: string;
  percentage: number;
  bucketType: string;
  color: string;
  icon: string;
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const methodId = body.methodId as string | undefined;
    const bucketsInput = body.buckets as CustomBucketPayload[] | undefined;

    if (!Array.isArray(bucketsInput) || bucketsInput.length === 0) {
      return NextResponse.json(
        { error: "Danh sách hũ không hợp lệ." },
        { status: 400 }
      );
    }

    const validation = validatePercentages(bucketsInput);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const method = methodId
      ? await prisma.allocationMethod.findFirst({
          where: { id: methodId, userId },
          include: { buckets: true },
        })
      : await prisma.allocationMethod.findUnique({
          where: { userId_code: { userId, code: "CUSTOM" } },
          include: { buckets: true },
        });

    if (!method) {
      return NextResponse.json(
        { error: "Không tìm thấy phương pháp Tùy chỉnh." },
        { status: 404 }
      );
    }

    // Update existing buckets, create new ones, remove deleted ones
    const existingIds = new Set(method.buckets.map((b) => b.id));
    const incomingIds = new Set(
      bucketsInput.map((b) => b.id).filter((id): id is string => Boolean(id && existingIds.has(id)))
    );

    const toDelete = method.buckets
      .filter((b) => !incomingIds.has(b.id))
      .map((b) => b.id);

    if (toDelete.length > 0) {
      await prisma.bucket.deleteMany({ where: { id: { in: toDelete } } });
    }

    for (let i = 0; i < bucketsInput.length; i++) {
      const b = bucketsInput[i];
      const safeCode = (
        b.code?.trim() ||
        `C_${i + 1}_${b.name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-zA-Z0-9]/g, "")
          .slice(0, 6)
          .toUpperCase()}`
      ).toUpperCase();

      if (b.id && existingIds.has(b.id)) {
        await prisma.bucket.update({
          where: { id: b.id },
          data: {
            name: b.name.trim(),
            code: safeCode,
            percentage: Number(b.percentage),
            bucketType: b.bucketType,
            color: b.color || "#3B82F6",
            icon: b.icon || "Wallet",
            sortOrder: i + 1,
          },
        });
      } else {
        await prisma.bucket.create({
          data: {
            methodId: method.id,
            name: b.name.trim(),
            code: `${safeCode}_${i + 1}`,
            percentage: Number(b.percentage),
            bucketType: b.bucketType,
            color: b.color || "#3B82F6",
            icon: b.icon || "Wallet",
            sortOrder: i + 1,
          },
        });
      }
    }

    if (body.activate !== false) {
      await prisma.userProfile.update({
        where: { id: userId },
        data: { activeMethodId: method.id },
      });
    }

    const sync = await recalculateMonthFinance(getMonthKey(), userId);
    const updatedMethod = await prisma.allocationMethod.findUnique({
      where: { id: method.id },
      include: { buckets: { orderBy: { sortOrder: "asc" } } },
    });

    return NextResponse.json({
      method: updatedMethod,
      activeMethod: sync.activeMethod,
      alerts: sync.alerts,
    });
  } catch (error) {
    console.error("PATCH /api/allocation-methods error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật cấu hình hũ tùy chỉnh." },
      { status: 500 }
    );
  }
}
