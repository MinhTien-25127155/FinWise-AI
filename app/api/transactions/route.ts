import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance, getOrCreateProfile } from "@/lib/finance-sync";
import { calculateAllocation, resolveBucketForCategory } from "@/lib/allocation-engine";
import { learnRuleFromTransaction } from "@/lib/category-learner";
import { normalizeTagsString } from "@/lib/insights-engine";
import { getMonthBounds, getMonthKey } from "@/lib/format";

export async function GET(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const { searchParams } = new URL(request.url);
    const range = searchParams.get("range") || "month"; // today | week | month | custom | all
    const monthKey = searchParams.get("month") || getMonthKey();
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const type = searchParams.get("type");
    const categoryId = searchParams.get("categoryId");
    const bucketId = searchParams.get("bucketId");
    const paymentMethod = searchParams.get("paymentMethod");
    const tag = searchParams.get("tag")?.trim().toLowerCase().replace(/^#+/, "");
    const search = searchParams.get("search")?.trim();

    const where: Record<string, unknown> = { userId };

    const now = new Date();
    if (range === "today") {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      where.date = { gte: start, lte: end };
    } else if (range === "week") {
      const dayOfWeek = (now.getDay() + 6) % 7; // Monday = 0
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek, 0, 0, 0, 0);
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      where.date = { gte: start, lte: end };
    } else if (range === "custom" && (from || to)) {
      const dateFilter: Record<string, Date> = {};
      if (from) dateFilter.gte = new Date(`${from}T00:00:00`);
      if (to) dateFilter.lte = new Date(`${to}T23:59:59.999`);
      where.date = dateFilter;
    } else if (range === "month") {
      const { start, end } = getMonthBounds(monthKey);
      where.date = { gte: start, lte: end };
    }

    if (type && type !== "ALL") where.type = type;
    if (categoryId && categoryId !== "ALL") where.categoryId = categoryId;
    if (bucketId && bucketId !== "ALL") where.bucketId = bucketId;
    if (paymentMethod && paymentMethod !== "ALL") {
      where.AND = [
        ...(Array.isArray(where.AND) ? (where.AND as unknown[]) : []),
        {
          OR: [{ paymentMethod }, { toPaymentMethod: paymentMethod }],
        },
      ];
    }
    if (tag) {
      where.tags = { contains: tag, mode: "insensitive" };
    }
    if (search) {
      const cleanSearchTag = search.replace(/^#+/, "");
      where.OR = [
        { description: { contains: search, mode: "insensitive" } },
        { note: { contains: search, mode: "insensitive" } },
        { tags: { contains: cleanSearchTag, mode: "insensitive" } },
      ];
    }

    const transactions = await prisma.transaction.findMany({
      where,
      include: {
        category: true,
        bucket: true,
        toBucket: true,
        allocations: { include: { bucket: true } },
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ transactions });
  } catch (error) {
    console.error("GET /api/transactions error:", error);
    return NextResponse.json(
      { error: "Không thể tải danh sách giao dịch." },
      { status: 500 }
    );
  }
}

interface IncomingTxPayload {
  amount: number;
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  description: string;
  note?: string | null;
  paymentMethod?: string;
  toPaymentMethod?: string | null;
  tags?: string | null;
  date?: string;
  categoryId?: string | null;
  bucketId?: string | null;
  toBucketId?: string | null;
  autoAllocate?: boolean;
  allocations?: Array<{ bucketId: string; percentage: number; amount: number }>;
  splitBill?: {
    totalPeople: number;
    owedAmount: number;
    counterparty?: string;
  } | null;
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const items: IncomingTxPayload[] = Array.isArray(body.items)
      ? body.items
      : [body];

    if (items.length === 0) {
      return NextResponse.json(
        { error: "Không có giao dịch nào để lưu." },
        { status: 400 }
      );
    }

    const profile = await getOrCreateProfile(userId);
    const activeMethod = profile.activeMethodId
      ? await prisma.allocationMethod.findFirst({
          where: { id: profile.activeMethodId, userId },
          include: { buckets: { orderBy: { sortOrder: "asc" } } },
        })
      : await prisma.allocationMethod.findFirst({
          where: { userId, code: "50_30_20" },
          include: { buckets: { orderBy: { sortOrder: "asc" } } },
        });

    const activeBuckets = activeMethod?.buckets ?? [];
    const categories = await prisma.category.findMany({ where: { userId } });
    const catMap = new Map(categories.map((c) => [c.id, c]));

    const createdTransactions = [];
    const affectedMonths = new Set<string>();

    for (const item of items) {
      const amount = Math.round(Number(item.amount));
      if (!Number.isFinite(amount) || amount <= 0) {
        return NextResponse.json(
          { error: "Số tiền giao dịch phải lớn hơn 0." },
          { status: 400 }
        );
      }

      const txDate = item.date ? new Date(item.date) : new Date();
      affectedMonths.add(getMonthKey(txDate));

      const txType = item.type || "EXPENSE";
      const category = item.categoryId ? catMap.get(item.categoryId) : undefined;
      const cleanTags = normalizeTagsString(item.tags);

      if (txType === "INCOME") {
        const shouldAllocate = item.autoAllocate !== false;
        let allocRows: Array<{ bucketId: string; percentage: number; amount: number }> = [];

        if (shouldAllocate && activeBuckets.length > 0) {
          if (item.allocations && item.allocations.length > 0) {
            allocRows = item.allocations.map((a) => ({
              bucketId: a.bucketId,
              percentage: a.percentage,
              amount: Math.round(a.amount),
            }));
          } else {
            allocRows = calculateAllocation(amount, activeBuckets).map((a) => ({
              bucketId: a.bucketId,
              percentage: a.percentage,
              amount: a.amount,
            }));
          }
        }

        const created = await prisma.transaction.create({
          data: {
            userId,
            amount,
            type: "INCOME",
            description: item.description?.trim() || "Thu nhập mới",
            note: item.note ?? null,
            paymentMethod: item.paymentMethod || "BANK_TRANSFER",
            tags: cleanTags,
            date: txDate,
            categoryId: category?.id ?? null,
            isAllocated: allocRows.length > 0,
            allocations:
              allocRows.length > 0
                ? { create: allocRows }
                : undefined,
          },
          include: {
            category: true,
            allocations: { include: { bucket: true } },
          },
        });
        createdTransactions.push(created);
      } else if (txType === "EXPENSE") {
        let resolvedBucketId = item.bucketId ?? null;
        if (!resolvedBucketId || !activeBuckets.some((b) => b.id === resolvedBucketId)) {
          const fallbackBucket = resolveBucketForCategory(category, activeBuckets);
          resolvedBucketId = fallbackBucket?.id ?? null;
        }

        const created = await prisma.transaction.create({
          data: {
            userId,
            amount,
            type: "EXPENSE",
            description: item.description?.trim() || "Chi tiêu mới",
            note: item.note ?? null,
            paymentMethod: item.paymentMethod || "BANK_TRANSFER",
            tags: cleanTags,
            date: txDate,
            categoryId: category?.id ?? null,
            bucketId: resolvedBucketId,
          },
          include: {
            category: true,
            bucket: true,
          },
        });
        createdTransactions.push(created);
        await learnRuleFromTransaction(
          userId,
          created.description,
          created.categoryId,
          created.bucketId
        );

        // If Split Bill is enabled, automatically create a LENT DebtRecord for the group's owed share
        if (
          item.splitBill &&
          Number(item.splitBill.owedAmount) > 0 &&
          Number(item.splitBill.totalPeople) >= 2
        ) {
          const owed = Math.round(Number(item.splitBill.owedAmount));
          const people = Math.round(Number(item.splitBill.totalPeople));
          await prisma.debtRecord.create({
            data: {
              userId,
              kind: "LENT",
              title: `Chia tiền: ${created.description}`,
              counterparty:
                item.splitBill.counterparty?.trim() || `Nhóm ${people} người`,
              totalAmount: owed,
              remainingAmount: owed,
              monthlyPayment: 0,
              status: "ACTIVE",
              note: `Tổng bill ${Math.round(amount + owed).toLocaleString("vi-VN")} ₫ chia ${people} người`,
            },
          });
        }
      } else {
        // TRANSFER
        const created = await prisma.transaction.create({
          data: {
            userId,
            amount,
            type: "TRANSFER",
            description: item.description?.trim() || "Chuyển tiền giữa các hũ",
            note: item.note ?? null,
            paymentMethod: item.paymentMethod || "BANK_TRANSFER",
            tags: cleanTags,
            date: txDate,
            bucketId: item.bucketId ?? null,
            toBucketId: item.toBucketId ?? null,
          },
          include: {
            bucket: true,
            toBucket: true,
          },
        });
        createdTransactions.push(created);
      }
    }

    const currentMonthKey = getMonthKey();
    affectedMonths.add(currentMonthKey);

    let latestSync = null;
    for (const mKey of affectedMonths) {
      const res = await recalculateMonthFinance(mKey, userId);
      if (mKey === currentMonthKey) latestSync = res;
    }

    return NextResponse.json(
      {
        transactions: createdTransactions,
        alerts: latestSync?.alerts ?? [],
        evaluation: latestSync?.evaluation ?? null,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/transactions error:", error);
    return NextResponse.json(
      { error: "Không thể lưu giao dịch." },
      { status: 500 }
    );
  }
}
