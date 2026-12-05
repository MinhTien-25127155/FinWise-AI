import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance, getOrCreateProfile } from "@/lib/finance-sync";
import { calculateAllocation, resolveBucketForCategory } from "@/lib/allocation-engine";
import { learnRuleFromTransaction } from "@/lib/category-learner";
import { normalizeTagsString } from "@/lib/insights-engine";
import {
  getMonthBounds,
  getMonthKey,
  getVietnamDayBounds,
  getVietnamWeekBounds,
} from "@/lib/format";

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
    const walletId = searchParams.get("walletId");
    const tag = searchParams.get("tag")?.trim().toLowerCase().replace(/^#+/, "");
    const search = searchParams.get("search")?.trim();
    const limitParam = searchParams.get("limit");
    const offsetParam = searchParams.get("offset");
    const limit = limitParam ? Math.min(200, Math.max(1, Number(limitParam) || 50)) : undefined;
    const offset = offsetParam ? Math.max(0, Number(offsetParam) || 0) : 0;

    const where: Record<string, unknown> = { userId };

    if (range === "today") {
      const { start, end } = getVietnamDayBounds();
      where.date = { gte: start, lte: end };
    } else if (range === "week") {
      const { start, end } = getVietnamWeekBounds();
      where.date = { gte: start, lte: end };
    } else if (range === "custom" && (from || to)) {
      const dateFilter: Record<string, Date> = {};
      if (from) dateFilter.gte = new Date(`${from}T00:00:00.000+07:00`);
      if (to) dateFilter.lte = new Date(`${to}T23:59:59.999+07:00`);
      where.date = dateFilter;
    } else if (range === "month") {
      const { start, end } = getMonthBounds(monthKey);
      where.date = { gte: start, lte: end };
    }

    if (type && type !== "ALL") where.type = type;
    if (categoryId && categoryId !== "ALL") where.categoryId = categoryId;
    if (bucketId && bucketId !== "ALL") where.bucketId = bucketId;
    if (walletId && walletId !== "ALL") {
      where.AND = [
        ...(Array.isArray(where.AND) ? (where.AND as unknown[]) : []),
        {
          OR: [{ walletId }, { toWalletId: walletId }],
        },
      ];
    } else if (paymentMethod && paymentMethod !== "ALL") {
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

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where,
        include: {
          category: true,
          bucket: true,
          toBucket: true,
          allocations: { include: { bucket: true } },
        },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        ...(limit !== undefined ? { take: limit, skip: offset } : {}),
      }),
      limit !== undefined ? prisma.transaction.count({ where }) : Promise.resolve(-1),
    ]);

    const resolvedTotal = total >= 0 ? total : transactions.length;
    return NextResponse.json({
      transactions,
      total: resolvedTotal,
      hasMore: limit !== undefined ? offset + transactions.length < resolvedTotal : false,
    });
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
  walletId?: string | null;
  toWalletId?: string | null;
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
            walletId: item.walletId ?? null,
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
            walletId: item.walletId ?? null,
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
            walletId: item.walletId ?? null,
            toWalletId: item.toWalletId ?? null,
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

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const ids: string[] = Array.isArray(body.ids)
      ? body.ids.map((x: unknown) => String(x)).filter(Boolean)
      : [];
    if (ids.length === 0) {
      return NextResponse.json({ error: "Chưa chọn giao dịch nào." }, { status: 400 });
    }

    const targets = await prisma.transaction.findMany({
      where: { id: { in: ids }, userId },
      select: { id: true, date: true },
    });
    if (targets.length === 0) {
      return NextResponse.json({ error: "Không tìm thấy giao dịch phù hợp." }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (body.categoryId !== undefined) data.categoryId = body.categoryId || null;
    if (body.bucketId !== undefined) data.bucketId = body.bucketId || null;
    if (body.paymentMethod !== undefined) data.paymentMethod = String(body.paymentMethod);
    if (body.walletId !== undefined) data.walletId = body.walletId || null;

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "Không có trường nào để cập nhật." }, { status: 400 });
    }

    await prisma.transaction.updateMany({
      where: { id: { in: targets.map((t) => t.id) }, userId },
      data,
    });

    const months = new Set(targets.map((t) => getMonthKey(t.date)));
    for (const m of months) {
      await recalculateMonthFinance(m, userId);
    }

    return NextResponse.json({ updatedCount: targets.length });
  } catch (error) {
    console.error("PATCH /api/transactions bulk error:", error);
    return NextResponse.json(
      { error: "Không thể cập nhật hàng loạt." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body.ids)
      ? body.ids.map((x: unknown) => String(x)).filter(Boolean)
      : [];
    if (ids.length === 0) {
      return NextResponse.json({ error: "Chưa chọn giao dịch để xóa." }, { status: 400 });
    }

    const targets = await prisma.transaction.findMany({
      where: { id: { in: ids }, userId },
      select: { id: true, date: true },
    });
    if (targets.length === 0) {
      return NextResponse.json({ deletedCount: 0 });
    }

    await prisma.transaction.deleteMany({
      where: { id: { in: targets.map((t) => t.id) }, userId },
    });

    const months = new Set(targets.map((t) => getMonthKey(t.date)));
    months.add(getMonthKey());
    for (const m of months) {
      await recalculateMonthFinance(m, userId);
    }

    return NextResponse.json({ deletedCount: targets.length });
  } catch (error) {
    console.error("DELETE /api/transactions bulk error:", error);
    return NextResponse.json(
      { error: "Không thể xóa hàng loạt giao dịch." },
      { status: 500 }
    );
  }
}
