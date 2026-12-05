import { prisma } from "./prisma";
import { getMonthBounds, getMonthKey } from "./format";

export const DEFAULT_WALLETS = [
  {
    name: "Ngân hàng",
    paymentMethod: "BANK_TRANSFER",
    initialBalance: 0,
    color: "#0284C7",
    icon: "Landmark",
    sortOrder: 1,
  },
  {
    name: "Tiền mặt",
    paymentMethod: "CASH",
    initialBalance: 0,
    color: "#059669",
    icon: "Banknote",
    sortOrder: 2,
  },
  {
    name: "Ví điện tử",
    paymentMethod: "E_WALLET",
    initialBalance: 0,
    color: "#D97706",
    icon: "Smartphone",
    sortOrder: 3,
  },
  {
    name: "Thẻ tín dụng",
    paymentMethod: "CREDIT_CARD",
    initialBalance: 0,
    color: "#7C3AED",
    icon: "CreditCard",
    sortOrder: 4,
  },
] as const;

export async function ensureUserWallets(userId: string) {
  const existing = await prisma.walletAccount.findMany({
    where: { userId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  if (existing.length > 0) return existing;

  await prisma.walletAccount.createMany({
    data: DEFAULT_WALLETS.map((w) => ({
      userId,
      name: w.name,
      paymentMethod: w.paymentMethod,
      initialBalance: w.initialBalance,
      color: w.color,
      icon: w.icon,
      sortOrder: w.sortOrder,
    })),
  });

  return prisma.walletAccount.findMany({
    where: { userId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

export function resolveWalletByIdOrMethod<
  T extends { id: string; paymentMethod: string },
>(wallets: T[], walletId?: string | null, paymentMethod?: string | null): T | undefined {
  if (walletId) {
    const exact = wallets.find((w) => w.id === walletId);
    if (exact) return exact;
  }
  const pm = paymentMethod || "BANK_TRANSFER";
  return wallets.find((w) => w.paymentMethod === pm) ?? wallets[0];
}

export interface ComputedWalletBalance {
  id: string;
  name: string;
  paymentMethod: string;
  initialBalance: number;
  currentBalance: number;
  monthIncome: number;
  monthExpense: number;
  color: string;
  icon: string;
}

export async function computeWalletBalances(
  userId: string,
  monthKey: string = getMonthKey()
): Promise<ComputedWalletBalance[]> {
  const wallets = await ensureUserWallets(userId);
  const { start, end } = getMonthBounds(monthKey);

  const [allGrouped, monthGrouped] = await Promise.all([
    prisma.transaction.groupBy({
      by: ["type", "walletId", "toWalletId", "paymentMethod", "toPaymentMethod"],
      where: { userId },
      _sum: { amount: true },
    }),
    prisma.transaction.groupBy({
      by: ["type", "walletId", "toWalletId", "paymentMethod", "toPaymentMethod"],
      where: {
        userId,
        date: { gte: start, lte: end },
      },
      _sum: { amount: true },
    }),
  ]);

  const walletIdSet = new Set(wallets.map((w) => w.id));
  const defaultIdByMethod = new Map<string, string>();
  for (const w of wallets) {
    if (!defaultIdByMethod.has(w.paymentMethod)) {
      defaultIdByMethod.set(w.paymentMethod, w.id);
    }
  }

  const pickTargetId = (
    walletId: string | null,
    paymentMethod: string | null
  ): string | null => {
    if (walletId && walletIdSet.has(walletId)) return walletId;
    const pm = paymentMethod || "BANK_TRANSFER";
    return defaultIdByMethod.get(pm) ?? null;
  };

  const netDelta = new Map<string, number>();
  for (const row of allGrouped) {
    const amt = row._sum.amount ?? 0;
    if (!amt) continue;
    const srcId = pickTargetId(row.walletId, row.paymentMethod);
    if (row.type === "INCOME" && srcId) {
      netDelta.set(srcId, (netDelta.get(srcId) ?? 0) + amt);
    } else if (row.type === "EXPENSE" && srcId) {
      netDelta.set(srcId, (netDelta.get(srcId) ?? 0) - amt);
    } else if (row.type === "TRANSFER" && (row.toWalletId || row.toPaymentMethod)) {
      const dstId = pickTargetId(row.toWalletId, row.toPaymentMethod);
      if (srcId) netDelta.set(srcId, (netDelta.get(srcId) ?? 0) - amt);
      if (dstId) netDelta.set(dstId, (netDelta.get(dstId) ?? 0) + amt);
    }
  }

  const mIncome = new Map<string, number>();
  const mExpense = new Map<string, number>();
  for (const row of monthGrouped) {
    const amt = row._sum.amount ?? 0;
    if (!amt) continue;
    const srcId = pickTargetId(row.walletId, row.paymentMethod);
    if (row.type === "INCOME" && srcId) {
      mIncome.set(srcId, (mIncome.get(srcId) ?? 0) + amt);
    } else if (row.type === "EXPENSE" && srcId) {
      mExpense.set(srcId, (mExpense.get(srcId) ?? 0) + amt);
    } else if (row.type === "TRANSFER" && (row.toWalletId || row.toPaymentMethod)) {
      const dstId = pickTargetId(row.toWalletId, row.toPaymentMethod);
      if (srcId) mExpense.set(srcId, (mExpense.get(srcId) ?? 0) + amt);
      if (dstId) mIncome.set(dstId, (mIncome.get(dstId) ?? 0) + amt);
    }
  }

  return wallets.map((w) => ({
    id: w.id,
    name: w.name,
    paymentMethod: w.paymentMethod,
    initialBalance: Math.round(w.initialBalance),
    currentBalance: Math.round(w.initialBalance + (netDelta.get(w.id) ?? 0)),
    monthIncome: Math.round(mIncome.get(w.id) ?? 0),
    monthExpense: Math.round(mExpense.get(w.id) ?? 0),
    color: w.color,
    icon: w.icon,
  }));
}
