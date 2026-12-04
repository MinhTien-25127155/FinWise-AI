import { prisma } from "./prisma";
import {
  calculateAllocation,
  resolveBucketForCategory,
} from "./allocation-engine";
import {
  evaluateAlerts,
  type AlertBucketSnapshot,
  type AlertTransactionSnapshot,
} from "./alert-engine";
import {
  getMonthBounds,
  getMonthKey,
  getPreviousMonthKey,
} from "./format";

export async function getOrCreateProfile(
  userId: string = "default-user",
  fallbackName?: string
) {
  let profile = await prisma.userProfile.findUnique({
    where: { id: userId },
  });
  if (!profile) {
    const defaultMethod = await prisma.allocationMethod.findFirst({
      where: { userId, code: "50_30_20" },
    });
    profile = await prisma.userProfile.create({
      data: {
        id: userId,
        name: fallbackName || (userId === "default-user" ? "Minh Anh" : "Người dùng"),
        currency: "VND",
        monthlyIncomeGoal: 25000000,
        minSavingsRatePercent: 20,
        activeMethodId: defaultMethod?.id ?? null,
      },
    });
  }
  return profile;
}

export async function recalculateMonthFinance(
  monthKey: string = getMonthKey(),
  userId: string = "default-user"
) {
  const profile = await getOrCreateProfile(userId);

  const methods = await prisma.allocationMethod.findMany({
    where: { userId },
    include: {
      buckets: {
        orderBy: { sortOrder: "asc" },
      },
    },
  });

  const activeMethod =
    methods.find((m) => m.id === profile.activeMethodId) ??
    methods.find((m) => m.code === "50_30_20") ??
    methods[0];

  if (!activeMethod) {
    throw new Error("Không tìm thấy phương pháp phân bổ tài chính nào.");
  }

  if (profile.activeMethodId !== activeMethod.id) {
    await prisma.userProfile.update({
      where: { id: profile.id },
      data: { activeMethodId: activeMethod.id },
    });
  }

  const activeBuckets = activeMethod.buckets;
  const activeBucketIds = new Set(activeBuckets.map((b) => b.id));
  const bucketMap = new Map(activeBuckets.map((b) => [b.id, b]));

  const { start, end } = getMonthBounds(monthKey);
  const prevMonthKey = getPreviousMonthKey(monthKey);
  const { start: prevStart, end: prevEnd } = getMonthBounds(prevMonthKey);

  const [monthTransactions, prevExpenses] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        userId,
        date: { gte: start, lte: end },
      },
      include: {
        category: true,
        bucket: true,
        toBucket: true,
        allocations: true,
      },
      orderBy: { date: "desc" },
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        type: "EXPENSE",
        date: { gte: prevStart, lte: prevEnd },
      },
      include: { category: true },
    }),
  ]);

  const allocatedByBucket = new Map<string, number>();
  const spentByBucket = new Map<string, number>();
  for (const b of activeBuckets) {
    allocatedByBucket.set(b.id, 0);
    spentByBucket.set(b.id, 0);
  }

  let totalIncome = 0;
  let totalExpense = 0;

  const evalTransactions: AlertTransactionSnapshot[] = [];

  for (const tx of monthTransactions) {
    if (tx.type === "INCOME") {
      totalIncome += tx.amount;
      if (tx.isAllocated) {
        const matchingAllocs = tx.allocations.filter((a) =>
          activeBucketIds.has(a.bucketId)
        );
        if (matchingAllocs.length > 0) {
          for (const alloc of matchingAllocs) {
            allocatedByBucket.set(
              alloc.bucketId,
              (allocatedByBucket.get(alloc.bucketId) ?? 0) + alloc.amount
            );
          }
        } else {
          const projected = calculateAllocation(tx.amount, activeBuckets);
          for (const p of projected) {
            allocatedByBucket.set(
              p.bucketId,
              (allocatedByBucket.get(p.bucketId) ?? 0) + p.amount
            );
          }
        }
      }
      evalTransactions.push({
        id: tx.id,
        amount: tx.amount,
        type: tx.type,
        description: tx.description,
        date: tx.date,
        categoryId: tx.categoryId,
        categoryName: tx.category?.name,
        bucketId: tx.bucketId,
        bucketType: tx.bucket?.bucketType,
      });
    } else if (tx.type === "EXPENSE") {
      totalExpense += tx.amount;
      let targetBucket =
        tx.bucketId && activeBucketIds.has(tx.bucketId)
          ? bucketMap.get(tx.bucketId)
          : undefined;
      if (!targetBucket) {
        targetBucket = resolveBucketForCategory(tx.category, activeBuckets);
      }
      if (targetBucket) {
        spentByBucket.set(
          targetBucket.id,
          (spentByBucket.get(targetBucket.id) ?? 0) + tx.amount
        );
      }
      evalTransactions.push({
        id: tx.id,
        amount: tx.amount,
        type: tx.type,
        description: tx.description,
        date: tx.date,
        categoryId: tx.categoryId,
        categoryName: tx.category?.name,
        bucketId: targetBucket?.id ?? tx.bucketId,
        bucketType: targetBucket?.bucketType ?? tx.bucket?.bucketType,
      });
    } else if (tx.type === "TRANSFER") {
      const fromBucket =
        tx.bucketId && activeBucketIds.has(tx.bucketId)
          ? bucketMap.get(tx.bucketId)
          : undefined;
      const toBucket =
        tx.toBucketId && activeBucketIds.has(tx.toBucketId)
          ? bucketMap.get(tx.toBucketId)
          : undefined;

      if (fromBucket && toBucket && fromBucket.id !== toBucket.id) {
        allocatedByBucket.set(
          fromBucket.id,
          Math.max(0, (allocatedByBucket.get(fromBucket.id) ?? 0) - tx.amount)
        );
        allocatedByBucket.set(
          toBucket.id,
          (allocatedByBucket.get(toBucket.id) ?? 0) + tx.amount
        );
      }
      evalTransactions.push({
        id: tx.id,
        amount: tx.amount,
        type: tx.type,
        description: tx.description,
        date: tx.date,
        bucketId: fromBucket?.id ?? tx.bucketId,
        bucketType: fromBucket?.bucketType ?? tx.bucket?.bucketType,
        toBucketId: toBucket?.id ?? tx.toBucketId,
        toBucketType: toBucket?.bucketType ?? tx.toBucket?.bucketType,
      });
    }
  }

  // Persist current month allocatedAmount & spentAmount onto active buckets
  await prisma.$transaction(
    activeBuckets.map((b) =>
      prisma.bucket.update({
        where: { id: b.id },
        data: {
          allocatedAmount: Math.round(allocatedByBucket.get(b.id) ?? 0),
          spentAmount: Math.round(spentByBucket.get(b.id) ?? 0),
        },
      })
    )
  );

  const bucketSnapshots: AlertBucketSnapshot[] = activeBuckets.map((b) => ({
    id: b.id,
    name: b.name,
    code: b.code,
    percentage: b.percentage,
    bucketType: b.bucketType,
    allocatedAmount: Math.round(allocatedByBucket.get(b.id) ?? 0),
    spentAmount: Math.round(spentByBucket.get(b.id) ?? 0),
  }));

  const prevCatTotals: Record<string, { name: string; total: number }> = {};
  for (const tx of prevExpenses) {
    if (!tx.categoryId) continue;
    if (!prevCatTotals[tx.categoryId]) {
      prevCatTotals[tx.categoryId] = {
        name: tx.category?.name ?? "Danh mục",
        total: 0,
      };
    }
    prevCatTotals[tx.categoryId].total += tx.amount;
  }

  const evaluation = evaluateAlerts({
    monthKey,
    totalIncome,
    totalExpense,
    minSavingsRatePercent: profile.minSavingsRatePercent,
    buckets: bucketSnapshots,
    transactions: evalTransactions,
    previousMonthCategoryTotals: prevCatTotals,
  });

  // Sync alerts to DB for this userId + monthKey while preserving isRead state
  const existingAlerts = await prisma.alert.findMany({
    where: { userId, monthKey },
  });
  const readSignatures = new Set(
    existingAlerts
      .filter((a) => a.isRead)
      .map((a) => `${a.type}::${a.title}`)
  );

  await prisma.$transaction([
    prisma.alert.deleteMany({ where: { userId, monthKey } }),
    ...evaluation.alerts.map((a) =>
      prisma.alert.create({
        data: {
          userId,
          type: a.type,
          severity: a.severity,
          title: a.title,
          message: a.message,
          actionHint: a.actionHint ?? null,
          bucketId: a.bucketId ?? null,
          isRead: readSignatures.has(`${a.type}::${a.title}`),
          monthKey,
        },
      })
    ),
  ]);

  const savedAlerts = await prisma.alert.findMany({
    where: { userId, monthKey },
    orderBy: { createdAt: "asc" },
  });

  return {
    profile,
    activeMethod: {
      ...activeMethod,
      buckets: activeBuckets.map((b) => ({
        ...b,
        allocatedAmount: Math.round(allocatedByBucket.get(b.id) ?? 0),
        spentAmount: Math.round(spentByBucket.get(b.id) ?? 0),
      })),
    },
    totalIncome,
    totalExpense,
    evaluation,
    alerts: savedAlerts,
    monthTransactions,
  };
}
