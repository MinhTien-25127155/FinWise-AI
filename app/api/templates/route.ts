// c:/Users/PC/AppForSelf/FinWise-AI/app/api/templates/route.ts
// TypeScript / Next.js API Route / Node / FinWise AI

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { ensureSystemMethodsAndCategories } from "@/lib/seed-service";

async function ensureDefaultTemplates(userId: string) {
  const existing = await prisma.quickTemplate.findMany({
    where: { userId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  if (existing.length > 0) return existing;

  await ensureSystemMethodsAndCategories(userId);
  const categories = await prisma.category.findMany({
    where: { userId, type: "EXPENSE" },
  });
  const findCat = (keyword: string) =>
    categories.find((c) => c.name.toLowerCase().includes(keyword));

  const food = findCat("ăn");
  const cafe = findCat("cafe");
  const move = findCat("di chuyển");

  const defaults = [
    {
      userId,
      name: "Cơm trưa",
      amount: 45000,
      type: "EXPENSE",
      categoryId: food?.id ?? categories[0]?.id ?? null,
      bucketId: food?.defaultBucketId ?? null,
      paymentMethod: "CASH",
      icon: "Utensils",
      color: "#F97316",
      sortOrder: 1,
    },
    {
      userId,
      name: "Cafe sáng",
      amount: 35000,
      type: "EXPENSE",
      categoryId: cafe?.id ?? food?.id ?? null,
      bucketId: cafe?.defaultBucketId ?? null,
      paymentMethod: "E_WALLET",
      icon: "Coffee",
      color: "#8B5CF6",
      sortOrder: 2,
    },
    {
      userId,
      name: "Đổ xăng",
      amount: 100000,
      type: "EXPENSE",
      categoryId: move?.id ?? categories[0]?.id ?? null,
      bucketId: move?.defaultBucketId ?? null,
      paymentMethod: "CASH",
      icon: "Car",
      color: "#0284C7",
      sortOrder: 3,
    },
    {
      userId,
      name: "Gửi xe",
      amount: 10000,
      type: "EXPENSE",
      categoryId: move?.id ?? categories[0]?.id ?? null,
      bucketId: move?.defaultBucketId ?? null,
      paymentMethod: "CASH",
      icon: "Car",
      color: "#0D9488",
      sortOrder: 4,
    },
  ];

  await prisma.quickTemplate.createMany({ data: defaults });
  return prisma.quickTemplate.findMany({
    where: { userId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

export async function GET() {
  try {
    const userId = await getActiveUserId();
    const templates = await ensureDefaultTemplates(userId);
    return NextResponse.json({ templates });
  } catch (error) {
    console.error("GET /api/templates error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách mẫu ghi nhanh." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const name = String(body.name || "").trim();
    const amount = Math.round(Number(body.amount));

    if (!name || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên mẫu và số tiền hợp lệ." },
        { status: 400 }
      );
    }

    const cat = body.categoryId
      ? await prisma.category.findFirst({
          where: { id: String(body.categoryId), userId },
        })
      : null;

    const count = await prisma.quickTemplate.count({ where: { userId } });
    const created = await prisma.quickTemplate.create({
      data: {
        userId,
        name: name.slice(0, 32),
        amount,
        type: body.type === "INCOME" ? "INCOME" : "EXPENSE",
        categoryId: cat?.id ?? null,
        bucketId: body.bucketId ? String(body.bucketId) : (cat?.defaultBucketId ?? null),
        paymentMethod: body.paymentMethod || "BANK_TRANSFER",
        icon: cat?.icon || body.icon || "Sparkles",
        color: cat?.color || body.color || "#0D9488",
        sortOrder: count + 1,
      },
    });

    return NextResponse.json({ template: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/templates error:", error);
    return NextResponse.json(
      { error: "Không thể tạo mẫu ghi nhanh." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Thiếu ID mẫu." }, { status: 400 });
    }
    await prisma.quickTemplate.deleteMany({ where: { id, userId } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/templates error:", error);
    return NextResponse.json(
      { error: "Không thể xóa mẫu ghi nhanh." },
      { status: 500 }
    );
  }
}
