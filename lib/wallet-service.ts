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
    orderBy: { sortOrder: "asc" },
  });
  if (existing.length > 0) return existing;

  for (const w of DEFAULT_WALLETS) {
    await prisma.walletAccount.upsert({
      where: { userId_paymentMethod: { userId, paymentMethod: w.paymentMethod } },
      update: {},
      create: {
        userId,
        name: w.name,
        paymentMethod: w.paymentMethod,
        initialBalance: w.initialBalance,
        color: w.color,
        icon: w.icon,
        sortOrder: w.sortOrder,
      },
    });
  }

  return prisma.walletAccount.findMany({
    where: { userId },
    orderBy: { sortOrder: "asc" },
  });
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

  const [allTxs, monthTxs] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId },
      select: { amount: true, type: true, paymentMethod: true, toPaymentMethod: true },
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        date: { gte: start, lte: end },
      },
      select: { amount: true, type: true, paymentMethod: true, toPaymentMethod: true },
    }),
  ]);

  const netDelta = new Map<string, number>();
  for (const tx of allTxs) {
    const pm = tx.paymentMethod || "BANK_TRANSFER";
    if (tx.type === "INCOME") {
      netDelta.set(pm, (netDelta.get(pm) ?? 0) + tx.amount);
    } else if (tx.type === "EXPENSE") {
      netDelta.set(pm, (netDelta.get(pm) ?? 0) - tx.amount);
    } else if (tx.type === "TRANSFER" && tx.toPaymentMethod) {
      netDelta.set(pm, (netDelta.get(pm) ?? 0) - tx.amount);
      netDelta.set(tx.toPaymentMethod, (netDelta.get(tx.toPaymentMethod) ?? 0) + tx.amount);
    }
  }

  const mIncome = new Map<string, number>();
  const mExpense = new Map<string, number>();
  for (const tx of monthTxs) {
    const pm = tx.paymentMethod || "BANK_TRANSFER";
    if (tx.type === "INCOME") {
      mIncome.set(pm, (mIncome.get(pm) ?? 0) + tx.amount);
    } else if (tx.type === "EXPENSE") {
      mExpense.set(pm, (mExpense.get(pm) ?? 0) + tx.amount);
    } else if (tx.type === "TRANSFER" && tx.toPaymentMethod) {
      mExpense.set(pm, (mExpense.get(pm) ?? 0) + tx.amount);
      mIncome.set(tx.toPaymentMethod, (mIncome.get(tx.toPaymentMethod) ?? 0) + tx.amount);
    }
  }

  return wallets.map((w) => ({
    id: w.id,
    name: w.name,
    paymentMethod: w.paymentMethod,
    initialBalance: Math.round(w.initialBalance),
    currentBalance: Math.round(w.initialBalance + (netDelta.get(w.paymentMethod) ?? 0)),
    monthIncome: Math.round(mIncome.get(w.paymentMethod) ?? 0),
    monthExpense: Math.round(mExpense.get(w.paymentMethod) ?? 0),
    color: w.color,
    icon: w.icon,
  }));
}
