"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  Target,
  CreditCard,
  TrendingUp,
  Plus,
  CheckCircle2,
  Trash2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { formatCompactVND, formatVND, getMonthKey } from "@/lib/format";
import { useToast } from "@/components/ToastProvider";
import type { ForecastResult } from "@/lib/forecast-engine";
import type { WalletDTO } from "@/types/finance";

interface RecurringBillDTO {
  id: string;
  name: string;
  amount: number;
  type: "EXPENSE" | "INCOME";
  dayOfMonth: number;
  paymentMethod: string;
  walletId?: string | null;
  autoPay?: boolean;
  lastPaidMonth: string | null;
  isPaidThisMonth: boolean;
  daysUntilDue: number;
  isDueSoon: boolean;
  note: string | null;
}

interface SavingsGoalDTO {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  monthlyContribution: number;
  color: string;
  isEmergencyFund: boolean;
  remaining: number;
  progressPct: number;
  monthsRemaining: number | null;
  projectedCompletionMonth: string | null;
}

interface DebtRecordDTO {
  id: string;
  kind: "CREDIT_CARD" | "INSTALLMENT" | "LENT" | "BORROWED";
  title: string;
  counterparty: string | null;
  totalAmount: number;
  remainingAmount: number;
  monthlyPayment: number;
  statementDay: number | null;
  dueDay: number | null;
  status: "ACTIVE" | "SETTLED";
  note: string | null;
}

type TabKey = "recurring" | "goals" | "debts" | "forecast";

const DEBT_KIND_LABELS: Record<string, { label: string; cls: string }> = {
  CREDIT_CARD: {
    label: "Thẻ tín dụng",
    cls: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  },
  INSTALLMENT: {
    label: "Trả góp",
    cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  },
  LENT: {
    label: "Cho mượn",
    cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  BORROWED: {
    label: "Đang nợ",
    cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  },
};

export default function PlanningPage() {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<TabKey>("recurring");
  const [reloadSeq, setReloadSeq] = useState(0);
  const [mobileFormOpen, setMobileFormOpen] = useState(false);

  const [bills, setBills] = useState<RecurringBillDTO[]>([]);
  const [goals, setGoals] = useState<SavingsGoalDTO[]>([]);
  const [debts, setDebts] = useState<DebtRecordDTO[]>([]);
  const [wallets, setWallets] = useState<WalletDTO[]>([]);
  const [selectedWalletId, setSelectedWalletId] = useState("");
  const [recordToLedger, setRecordToLedger] = useState(true);
  const [partialDebtInputs, setPartialDebtInputs] = useState<Record<string, string>>({});
  const [forecast, setForecast] = useState<ForecastResult | null>(null);

  // Recurring form
  const [billName, setBillName] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [billDay, setBillDay] = useState("5");
  const [billType, setBillType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [billAutoPay, setBillAutoPay] = useState(false);

  // Goal form
  const [goalName, setGoalName] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalCurrent, setGoalCurrent] = useState("0");
  const [goalMonthly, setGoalMonthly] = useState("2000000");
  const [goalEmergency, setGoalEmergency] = useState(false);
  const [contributeInputs, setContributeInputs] = useState<Record<string, string>>({});

  // Debt form
  const [debtKind, setDebtKind] = useState<DebtRecordDTO["kind"]>("CREDIT_CARD");
  const [debtTitle, setDebtTitle] = useState("");
  const [debtParty, setDebtParty] = useState("");
  const [debtTotal, setDebtTotal] = useState("");
  const [debtMonthly, setDebtMonthly] = useState("0");
  const [debtStatementDay, setDebtStatementDay] = useState("20");
  const [debtDueDay, setDebtDueDay] = useState("5");

  // What-If sliders: categoryId -> % cut (0-60)
  const [whatIfCuts, setWhatIfCuts] = useState<Record<string, number>>({});

  useEffect(() => {
    let cancelled = false;
    async function loadAll() {
      const [bRes, gRes, dRes, fRes, wRes] = await Promise.all([
        fetch("/api/recurring", { cache: "no-store" }),
        fetch("/api/goals", { cache: "no-store" }),
        fetch("/api/debts", { cache: "no-store" }),
        fetch(`/api/forecast?month=${getMonthKey()}`, { cache: "no-store" }),
        fetch("/api/wallets", { cache: "no-store" }),
      ]);
      if (cancelled) return;
      if (bRes.ok) setBills((await bRes.json()).bills ?? []);
      if (gRes.ok) setGoals((await gRes.json()).goals ?? []);
      if (dRes.ok) setDebts((await dRes.json()).records ?? []);
      if (fRes.ok) setForecast((await fRes.json()).forecast ?? null);
      if (wRes.ok) {
        const wList: WalletDTO[] = (await wRes.json()).wallets ?? [];
        setWallets(wList);
        setSelectedWalletId((prev) => prev || wList[0]?.id || "");
      }
    }
    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [reloadSeq]);

  // Recurring handlers
  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/recurring", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: billName,
        amount: Number(billAmount),
        dayOfMonth: Number(billDay),
        type: billType,
        autoPay: billAutoPay,
        walletId: selectedWalletId || null,
        paymentMethod:
          wallets.find((w) => w.id === selectedWalletId)?.paymentMethod ??
          "BANK_TRANSFER",
      }),
    });
    if (res.ok) {
      setBillName("");
      setBillAmount("");
      setBillAutoPay(false);
      setMobileFormOpen(false);
      setReloadSeq((s) => s + 1);
      pushToast({ tone: "success", title: "Đã thêm hóa đơn định kỳ" });
    }
  };

  const handleToggleAutoPay = async (bill: RecurringBillDTO) => {
    const res = await fetch("/api/recurring", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: bill.id, autoPay: !bill.autoPay }),
    });
    if (res.ok) {
      setReloadSeq((s) => s + 1);
      pushToast({
        tone: "info",
        title: !bill.autoPay
          ? `Đã bật tự động ghi sổ cho "${bill.name}"`
          : `Đã chuyển "${bill.name}" sang ghi thủ công`,
      });
    }
  };

  const handlePayNow = async (bill: RecurringBillDTO) => {
    const res = await fetch("/api/recurring", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: bill.id, action: "payNow" }),
    });
    if (res.ok) {
      setReloadSeq((s) => s + 1);
      pushToast({
        tone: "success",
        title: `Đã ghi nhận 1 chạm: ${bill.name} (${formatVND(bill.amount)})`,
      });
    }
  };

  const handleDeleteBill = async (id: string) => {
    await fetch(`/api/recurring?id=${id}`, { method: "DELETE" });
    setReloadSeq((s) => s + 1);
  };

  // Goal handlers
  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: goalName,
        targetAmount: Number(goalTarget),
        currentAmount: Number(goalCurrent) || 0,
        monthlyContribution: Number(goalMonthly) || 1000000,
        isEmergencyFund: goalEmergency,
      }),
    });
    if (res.ok) {
      setGoalName("");
      setGoalTarget("");
      setGoalCurrent("0");
      setMobileFormOpen(false);
      setReloadSeq((s) => s + 1);
      pushToast({ tone: "success", title: "Đã tạo mục tiêu tiết kiệm mới" });
    }
  };

  const handleContributeGoal = async (goalId: string) => {
    const raw = Number(contributeInputs[goalId] || 0);
    if (raw <= 0) return;
    const chosenWallet = wallets.find((w) => w.id === selectedWalletId);
    const res = await fetch("/api/goals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: goalId,
        action: "contribute",
        amount: raw,
        recordTransaction: recordToLedger,
        walletId: chosenWallet?.id ?? null,
        paymentMethod: chosenWallet?.paymentMethod ?? "BANK_TRANSFER",
      }),
    });
    if (res.ok) {
      setContributeInputs((prev) => ({ ...prev, [goalId]: "" }));
      setReloadSeq((s) => s + 1);
      pushToast({
        tone: "success",
        title: `Đã nạp +${formatVND(raw)} vào mục tiêu!`,
        description: recordToLedger ? "Đã đồng bộ vào sổ giao dịch & số dư ví." : undefined,
      });
    }
  };

  const handleDeleteGoal = async (id: string) => {
    await fetch(`/api/goals?id=${id}`, { method: "DELETE" });
    setReloadSeq((s) => s + 1);
  };

  // Debt handlers
  const handleAddDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/debts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: debtKind,
        title: debtTitle,
        counterparty: debtParty,
        totalAmount: Number(debtTotal),
        monthlyPayment: Number(debtMonthly) || 0,
        statementDay: debtKind === "CREDIT_CARD" ? Number(debtStatementDay) : null,
        dueDay: Number(debtDueDay) || null,
      }),
    });
    if (res.ok) {
      setDebtTitle("");
      setDebtParty("");
      setDebtTotal("");
      setMobileFormOpen(false);
      setReloadSeq((s) => s + 1);
      pushToast({ tone: "success", title: "Đã thêm bản ghi thẻ / công nợ" });
    }
  };

  const handleSettleDebt = async (id: string) => {
    const chosenWallet = wallets.find((w) => w.id === selectedWalletId);
    const res = await fetch("/api/debts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        action: "settle",
        recordTransaction: recordToLedger,
        walletId: chosenWallet?.id ?? null,
        paymentMethod: chosenWallet?.paymentMethod ?? "BANK_TRANSFER",
      }),
    });
    if (res.ok) {
      setReloadSeq((s) => s + 1);
      pushToast({
        tone: "success",
        title: "Đã đánh dấu tất toán hoàn toàn!",
        description: recordToLedger ? "Đã đồng bộ thu/chi vào sổ giao dịch & ví." : undefined,
      });
    }
  };

  const handlePayPartDebt = async (id: string) => {
    const amt = Number(partialDebtInputs[id] || 0);
    if (amt <= 0) return;
    const chosenWallet = wallets.find((w) => w.id === selectedWalletId);
    const res = await fetch("/api/debts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        action: "payPart",
        amount: amt,
        recordTransaction: recordToLedger,
        walletId: chosenWallet?.id ?? null,
        paymentMethod: chosenWallet?.paymentMethod ?? "BANK_TRANSFER",
      }),
    });
    if (res.ok) {
      setPartialDebtInputs((prev) => ({ ...prev, [id]: "" }));
      setReloadSeq((s) => s + 1);
      pushToast({
        tone: "success",
        title: `Đã ghi nhận thanh toán ${formatVND(amt)}!`,
        description: recordToLedger ? "Đã cập nhật sổ giao dịch & số dư ví." : undefined,
      });
    }
  };

  const handleDeleteDebt = async (id: string) => {
    await fetch(`/api/debts?id=${id}`, { method: "DELETE" });
    setReloadSeq((s) => s + 1);
  };

  // What-If calculation
  const whatIfSavings = useMemo(() => {
    if (!forecast) return { monthlyExtra: 0, yearlyExtra: 0, newProjectedEnd: 0 };
    let monthlyExtra = 0;
    for (const slice of forecast.categorySlices) {
      const cutPct = whatIfCuts[slice.categoryId] ?? 0;
      monthlyExtra += Math.round((slice.total * cutPct) / 100);
    }
    return {
      monthlyExtra,
      yearlyExtra: monthlyExtra * 12,
      newProjectedEnd: forecast.projectedMonthEndBalance + monthlyExtra,
    };
  }, [forecast, whatIfCuts]);

  const TABS: Array<{
    key: TabKey;
    label: string;
    shortLabel: string;
    Icon: typeof Target;
  }> = [
    { key: "recurring", label: "Hóa đơn Định kỳ", shortLabel: "Định kỳ", Icon: CalendarClock },
    { key: "goals", label: "Mục tiêu & Quỹ Khẩn cấp", shortLabel: "Mục tiêu", Icon: Target },
    { key: "debts", label: "Thẻ tín dụng & Công nợ", shortLabel: "Thẻ & Nợ", Icon: CreditCard },
    { key: "forecast", label: "Dự báo & What-If", shortLabel: "Dự báo", Icon: TrendingUp },
  ];

  const switchTab = (next: TabKey) => {
    setTab(next);
    setMobileFormOpen(false);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="hidden md:block">
        <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight">
          Kế Hoạch, Mục Tiêu &amp; Dự Báo Tài Chính
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Quản lý hóa đơn định kỳ, tích lũy mục tiêu, theo dõi thẻ tín dụng/trả góp và mô phỏng kịch bản What-If.
        </p>
      </div>

      {/* 4-Column Segmented Tab Strip — All 4 tabs visible at a glance on mobile */}
      <div
        role="tablist"
        aria-label="Công cụ lập kế hoạch tài chính"
        className="grid grid-cols-4 gap-1 p-1.5 rounded-2xl surface-card"
      >
        {TABS.map(({ key, label, shortLabel, Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(key)}
              className={`min-h-[48px] sm:min-h-[42px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-1 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-[10.5px] sm:text-sm font-semibold active:scale-95 transition-all duration-150 ${
                active
                  ? "bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="sm:hidden whitespace-nowrap">{shortLabel}</span>
              <span className="hidden sm:inline whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Mobile Collapsible Create-New Trigger (for tabs 1-3) */}
      {tab !== "forecast" && (
        <button
          type="button"
          onClick={() => setMobileFormOpen((v) => !v)}
          aria-expanded={mobileFormOpen}
          className="lg:hidden w-full min-h-[46px] inline-flex items-center justify-between px-4 py-2.5 rounded-2xl border border-teal-500/35 bg-teal-500/10 text-teal-700 dark:text-teal-300 text-sm font-semibold active:scale-[0.99] transition-all"
        >
          <span className="inline-flex items-center gap-2">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {tab === "recurring"
              ? "Thêm hóa đơn / lương định kỳ"
              : tab === "goals"
                ? "Tạo mục tiêu tiết kiệm mới"
                : "Thêm thẻ tín dụng / công nợ"}
          </span>
          {mobileFormOpen ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      )}

      {/* TAB 1: RECURRING BILLS */}
      {tab === "recurring" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
          <form
            onSubmit={handleAddBill}
            className={`${
              mobileFormOpen ? "block" : "hidden lg:block"
            } lg:order-2 lg:col-span-5 surface-card rounded-[20px] p-4 sm:p-5 space-y-4 h-fit`}
          >
            <h2 className="text-base font-bold">Thêm Hóa đơn / Thu nhập Định kỳ</h2>
            <div>
              <label htmlFor="rb-name" className="block text-xs font-semibold mb-1">
                Tên khoản định kỳ
              </label>
              <input
                id="rb-name"
                type="text"
                required
                placeholder="VD: Internet FPT, Gói Gym, Tiền nhà..."
                value={billName}
                onChange={(e) => setBillName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-base sm:text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rb-amt" className="block text-xs font-semibold mb-1">
                  Số tiền (VNĐ)
                </label>
                <input
                  id="rb-amt"
                  type="number"
                  inputMode="numeric"
                  required
                  min={1000}
                  placeholder="280000"
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-base sm:text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="rb-day" className="block text-xs font-semibold mb-1">
                  Ngày hàng tháng (1–31)
                </label>
                <input
                  id="rb-day"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={31}
                  value={billDay}
                  onChange={(e) => setBillDay(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-base sm:text-sm tabular-nums"
                />
              </div>
            </div>
            <div>
              <label htmlFor="rb-type" className="block text-xs font-semibold mb-1">
                Loại
              </label>
              <select
                id="rb-type"
                value={billType}
                onChange={(e) =>
                  setBillType(e.target.value === "INCOME" ? "INCOME" : "EXPENSE")
                }
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-base sm:text-sm"
              >
                <option value="EXPENSE">Chi tiêu định kỳ (Hóa đơn)</option>
                <option value="INCOME">Thu nhập định kỳ (Lương)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={billAutoPay}
                onChange={(e) => setBillAutoPay(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-600"
              />
              <span>Tự động ghi giao dịch vào ngày đến hạn (qua Cron 08:00)</span>
            </label>
            <button
              type="submit"
              className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-sm text-sm font-semibold active:scale-[0.98] transition-all"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Lưu khoản định kỳ
            </button>
          </form>

          <div className="lg:order-1 lg:col-span-7 space-y-3">
            {bills.length === 0 ? (
              <div className="surface-card rounded-[20px] p-8 text-center text-sm text-[var(--text-muted)]">
                Chưa có hóa đơn định kỳ nào. Hãy thêm tiền nhà, điện nước, Internet hoặc lương cố định!
              </div>
            ) : (
              bills.map((bill) => (
                <div
                  key={bill.id}
                  className={`surface-card rounded-[20px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    bill.isDueSoon ? "border-amber-500/45" : ""
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold">{bill.name}</span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                        Ngày {bill.dayOfMonth}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleAutoPay(bill)}
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full transition-colors ${
                          bill.autoPay
                            ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                            : "bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {bill.autoPay ? "Tự động ghi" : "Ghi tay"}
                      </button>
                      {bill.isPaidThisMonth ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          Đã ghi tháng này
                        </span>
                      ) : bill.isDueSoon ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300">
                          Sắp đến hạn
                        </span>
                      ) : null}
                    </div>
                    {bill.note && (
                      <p className="text-xs text-[var(--text-muted)]">{bill.note}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--border-subtle)]">
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        bill.type === "INCOME"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {bill.type === "INCOME" ? "+" : "-"}
                      {formatVND(bill.amount)}
                    </span>
                    <div className="flex items-center gap-2">
                      {!bill.isPaidThisMonth && (
                        <button
                          type="button"
                          onClick={() => handlePayNow(bill)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold active:scale-95 transition-all"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Ghi 1 chạm
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteBill(bill.id)}
                        aria-label={`Xóa ${bill.name}`}
                        className="h-10 w-10 inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SAVINGS GOALS & EMERGENCY FUND */}
      {tab === "goals" && (
        <div className="space-y-3">
          {wallets.length > 0 && (
            <div className="surface-card rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={recordToLedger}
                  onChange={(e) => setRecordToLedger(e.target.checked)}
                  className="h-4 w-4 rounded accent-teal-600"
                />
                <span>Tự động ghi vào sổ giao dịch &amp; trừ số dư ví khi nạp mục tiêu</span>
              </label>
              {recordToLedger && (
                <select
                  aria-label="Chọn ví nạp mục tiêu"
                  value={selectedWalletId}
                  onChange={(e) => setSelectedWalletId(e.target.value)}
                  className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-1.5 text-xs font-semibold"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      Ví: {w.name} ({formatCompactVND(w.currentBalance)})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
          <form
            onSubmit={handleAddGoal}
            className={`${
              mobileFormOpen ? "block" : "hidden lg:block"
            } lg:order-2 lg:col-span-5 surface-card rounded-[20px] p-4 sm:p-5 space-y-4 h-fit`}
          >
            <h2 className="text-base font-bold">Tạo Mục tiêu Tiết kiệm Mới</h2>
            <div>
              <label htmlFor="g-name" className="block text-xs font-semibold mb-1">
                Tên mục tiêu
              </label>
              <input
                id="g-name"
                type="text"
                required
                placeholder="VD: Mua Laptop 30tr, Quỹ khẩn cấp..."
                value={goalName}
                onChange={(e) => setGoalName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-base sm:text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="g-target" className="block text-xs font-semibold mb-1">
                  Số tiền mục tiêu
                </label>
                <input
                  id="g-target"
                  type="number"
                  inputMode="numeric"
                  required
                  min={100000}
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-base sm:text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="g-cur" className="block text-xs font-semibold mb-1">
                  Đã có sẵn
                </label>
                <input
                  id="g-cur"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-base sm:text-sm tabular-nums"
                />
              </div>
            </div>
            <div>
              <label htmlFor="g-mon" className="block text-xs font-semibold mb-1">
                Trích mỗi tháng (để dự báo tháng hoàn thành)
              </label>
              <input
                id="g-mon"
                type="number"
                inputMode="numeric"
                min={0}
                value={goalMonthly}
                onChange={(e) => setGoalMonthly(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-base sm:text-sm tabular-nums"
              />
            </div>
            <label className="min-h-[40px] inline-flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={goalEmergency}
                onChange={(e) => setGoalEmergency(e.target.checked)}
                className="h-4 w-4"
              />
              Đánh dấu là Quỹ Khẩn cấp ưu tiên
            </label>
            <button
              type="submit"
              className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-sm text-sm font-semibold active:scale-[0.98] transition-all"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Thêm mục tiêu
            </button>
          </form>

          <div className="lg:order-1 lg:col-span-7 space-y-3.5">
            {goals.map((g) => (
              <div
                key={g.id}
                className={`surface-card rounded-[20px] p-4 sm:p-5 space-y-3.5 ${
                  g.isEmergencyFund ? "border-emerald-500/40" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {g.isEmergencyFund && (
                        <ShieldCheck
                          className="h-4.5 w-4.5 text-emerald-500 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <h3 className="text-sm sm:text-base font-bold">{g.name}</h3>
                      {g.isEmergencyFund && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          Quỹ Khẩn Cấp
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Đóng góp: <strong>{formatCompactVND(g.monthlyContribution)}/tháng</strong>
                      {g.projectedCompletionMonth && g.remaining > 0
                        ? ` · Đạt vào ${g.projectedCompletionMonth} (${g.monthsRemaining}T)`
                        : g.remaining === 0
                          ? " · Hoàn thành!"
                          : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {g.progressPct}%
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteGoal(g.id)}
                      aria-label={`Xóa mục tiêu ${g.name}`}
                      className="h-10 w-10 inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="h-2.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${g.progressPct}%`, backgroundColor: g.color }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <span>
                    Tích lũy: <strong>{formatVND(g.currentAmount)}</strong> /{" "}
                    {formatCompactVND(g.targetAmount)}
                  </span>
                  <span className="text-[var(--text-muted)]">
                    Thiếu: <strong>{formatVND(g.remaining)}</strong>
                  </span>
                </div>

                {g.remaining > 0 && (
                  <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={10000}
                      step={100000}
                      placeholder="Số tiền nạp thêm..."
                      value={contributeInputs[g.id] ?? ""}
                      onChange={(e) =>
                        setContributeInputs((prev) => ({
                          ...prev,
                          [g.id]: e.target.value,
                        }))
                      }
                      className="flex-1 min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-1.5 text-sm sm:text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => handleContributeGoal(g.id)}
                      className="min-h-[42px] px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0 active:scale-95 transition-all"
                    >
                      + Nạp tiền
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        </div>
      )}

      {/* TAB 3: CREDIT CARDS, INSTALLMENTS & DEBTS */}
      {tab === "debts" && (
        <div className="space-y-3">
          {wallets.length > 0 && (
            <div className="surface-card rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={recordToLedger}
                  onChange={(e) => setRecordToLedger(e.target.checked)}
                  className="h-4 w-4 rounded accent-teal-600"
                />
                <span>Tự động ghi thu/chi &amp; cập nhật số dư ví khi thu hồi / trả nợ</span>
              </label>
              {recordToLedger && (
                <select
                  aria-label="Chọn ví thanh toán công nợ"
                  value={selectedWalletId}
                  onChange={(e) => setSelectedWalletId(e.target.value)}
                  className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-1.5 text-xs font-semibold"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      Ví: {w.name} ({formatCompactVND(w.currentBalance)})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
          <form
            onSubmit={handleAddDebt}
            className={`${
              mobileFormOpen ? "block" : "hidden lg:block"
            } lg:order-2 lg:col-span-5 surface-card rounded-[20px] p-4 sm:p-5 space-y-3.5 h-fit`}
          >
            <h2 className="text-base font-bold">Thêm Thẻ tín dụng / Trả góp / Công nợ</h2>
            <div>
              <label htmlFor="d-kind" className="block text-xs font-semibold mb-1">
                Phân loại
              </label>
              <select
                id="d-kind"
                value={debtKind}
                onChange={(e) => setDebtKind(e.target.value as DebtRecordDTO["kind"])}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-base sm:text-sm"
              >
                <option value="CREDIT_CARD">Thẻ tín dụng (Sao kê)</option>
                <option value="INSTALLMENT">Trả góp hàng tháng</option>
                <option value="LENT">Cho bạn bè mượn / Ứng tiền nhóm</option>
                <option value="BORROWED">Đang vay / Nợ người khác</option>
              </select>
            </div>
            <div>
              <label htmlFor="d-title" className="block text-xs font-semibold mb-1">
                Tiêu đề khoản
              </label>
              <input
                id="d-title"
                type="text"
                required
                placeholder="VD: Thẻ Visa VIB, Trả góp laptop..."
                value={debtTitle}
                onChange={(e) => setDebtTitle(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-base sm:text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="d-party" className="block text-xs font-semibold mb-1">
                  Ngân hàng / Tên người
                </label>
                <input
                  id="d-party"
                  type="text"
                  placeholder="VD: VIB, Minh Tuấn"
                  value={debtParty}
                  onChange={(e) => setDebtParty(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-base sm:text-sm"
                />
              </div>
              <div>
                <label htmlFor="d-total" className="block text-xs font-semibold mb-1">
                  Số tiền (VNĐ)
                </label>
                <input
                  id="d-total"
                  type="number"
                  inputMode="numeric"
                  required
                  min={1000}
                  value={debtTotal}
                  onChange={(e) => setDebtTotal(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-base sm:text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="col-span-2 sm:col-span-1">
                <label htmlFor="d-mon" className="block text-xs font-semibold mb-1">
                  Trả/tháng
                </label>
                <input
                  id="d-mon"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={debtMonthly}
                  onChange={(e) => setDebtMonthly(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-base sm:text-xs tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="d-st" className="block text-xs font-semibold mb-1">
                  Ngày sao kê
                </label>
                <input
                  id="d-st"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={31}
                  value={debtStatementDay}
                  onChange={(e) => setDebtStatementDay(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-base sm:text-xs tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="d-due" className="block text-xs font-semibold mb-1">
                  Hạn trả
                </label>
                <input
                  id="d-due"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={31}
                  value={debtDueDay}
                  onChange={(e) => setDebtDueDay(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-base sm:text-xs tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-sm text-sm font-semibold active:scale-[0.98] transition-all"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Lưu bản ghi
            </button>
          </form>

          <div className="lg:order-1 lg:col-span-7 space-y-3">
            {debts.map((d) => {
              const badge = DEBT_KIND_LABELS[d.kind] ?? DEBT_KIND_LABELS.LENT;
              return (
                <div
                  key={d.id}
                  className={`surface-card rounded-[20px] p-4 space-y-2.5 ${
                    d.status === "SETTLED" ? "opacity-65" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <h3 className="text-sm font-bold">{d.title}</h3>
                        {d.status === "SETTLED" && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            Đã tất toán
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        {d.counterparty ? `Đối tác: ${d.counterparty} · ` : ""}
                        {d.statementDay ? `Sao kê ngày ${d.statementDay} · ` : ""}
                        {d.dueDay ? `Hạn trả ngày ${d.dueDay}` : ""}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold tabular-nums">
                        Còn {formatVND(d.remainingAmount)}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        Tổng: {formatCompactVND(d.totalAmount)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <span className="text-xs text-[var(--text-secondary)] truncate">
                      {d.monthlyPayment > 0
                        ? `Trả/tháng: ${formatVND(d.monthlyPayment)}`
                        : d.note || "Ghi nhớ công nợ"}
                    </span>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {d.status !== "SETTLED" && (
                        <>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={1000}
                              step={50000}
                              placeholder={d.kind === "LENT" ? "Thu 1 phần..." : "Trả 1 phần..."}
                              value={partialDebtInputs[d.id] ?? ""}
                              onChange={(e) =>
                                setPartialDebtInputs((prev) => ({
                                  ...prev,
                                  [d.id]: e.target.value,
                                }))
                              }
                              className="w-28 min-h-[38px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-2.5 py-1 text-xs tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => handlePayPartDebt(d.id)}
                              className="min-h-[38px] px-2.5 py-1 rounded-xl border border-teal-500/35 bg-teal-500/10 text-teal-800 dark:text-teal-200 text-xs font-semibold active:scale-95 transition-all"
                            >
                              {d.kind === "LENT" ? "Thu" : "Trả"}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSettleDebt(d.id)}
                            className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold active:scale-95 transition-all"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Tất toán
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteDebt(d.id)}
                        aria-label={`Xóa ${d.title}`}
                        className="h-10 w-10 inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        </div>
      )}

      {/* TAB 4: END-OF-MONTH FORECAST & WHAT-IF SIMULATOR */}
      {tab === "forecast" && forecast && (
        <div className="space-y-4 sm:space-y-5">
          {/* Forecast KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div className="surface-card rounded-[20px] p-4">
              <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Số dư ròng hiện tại (Ngày {forecast.currentDay})
              </span>
              <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1.5">
                {formatVND(forecast.currentNetBalance)}
              </p>
            </div>
            <div className="surface-card rounded-[20px] p-4">
              <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Dự phóng cuối tháng
              </span>
              <p
                className={`text-xl sm:text-2xl font-bold tabular-nums mt-1.5 ${
                  forecast.willMeetSavingsTarget
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {formatVND(forecast.projectedMonthEndBalance)}
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Mục tiêu: {formatVND(forecast.targetSavingsAmount)}
              </p>
            </div>
            <div className="surface-card rounded-[20px] p-4 border-emerald-500/35">
              <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Kịch bản What-If (1 năm)
              </span>
              <p className="text-xl sm:text-2xl font-bold tabular-nums mt-1.5 text-emerald-600 dark:text-emerald-400">
                +{formatVND(whatIfSavings.yearlyExtra)}
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Tiết kiệm thêm +{formatVND(whatIfSavings.monthlyExtra)}/tháng
              </p>
            </div>
          </div>

          {/* Cashflow Projection AreaChart */}
          <div className="surface-card rounded-[20px] p-4 sm:p-5">
            <div className="mb-3.5 sm:mb-4">
              <h2 className="text-sm sm:text-base font-bold">
                Dự phóng Dòng tiền Cuối tháng ({forecast.monthKey})
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">
                Xanh dương: thực tế · Cam nét đứt: dự phóng ngày {forecast.totalDays} · Xanh lá: mục tiêu
              </p>
            </div>
            <div className="h-56 sm:h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  data={forecast.dailySeries}
                  margin={{ top: 10, right: 8, left: -12, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border-subtle)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                    interval={3}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactVND(Number(v))}
                    tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                    width={48}
                  />
                  <Tooltip
                    formatter={(val, name) => [
                      formatVND(Number(val ?? 0)),
                      name === "actualBalance"
                        ? "Số dư thực tế"
                        : "Dự phóng cuối tháng",
                    ]}
                    contentStyle={{
                      backgroundColor: "var(--bg-surface-solid)",
                      borderColor: "var(--border-strong)",
                      borderRadius: "0.85rem",
                      fontSize: "12px",
                    }}
                  />
                  <ReferenceLine
                    y={forecast.targetSavingsAmount}
                    stroke="#10B981"
                    strokeDasharray="4 4"
                    label={{
                      value: "Mục tiêu",
                      fill: "#10B981",
                      fontSize: 11,
                      position: "insideTopRight",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="actualBalance"
                    stroke="#2563EB"
                    fill="#2563EB"
                    fillOpacity={0.18}
                    strokeWidth={2.5}
                    connectNulls
                  />
                  <Area
                    type="monotone"
                    dataKey="projectedBalance"
                    stroke="#F59E0B"
                    strokeDasharray="5 5"
                    fill="#F59E0B"
                    fillOpacity={0.1}
                    strokeWidth={2.5}
                    connectNulls
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* What-If Interactive Sliders */}
          <div className="surface-card rounded-[20px] p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="h-5 w-5 text-blue-600 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-sm sm:text-base font-bold">
                  Mô phỏng &quot;What-If&quot; — Cắt giảm chi tiêu
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Kéo thanh trượt để tính tiền dư thêm sau 1 tháng và 1 năm
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {forecast.categorySlices.slice(0, 6).map((slice) => {
                const cutPct = whatIfCuts[slice.categoryId] ?? 0;
                const savedMonth = Math.round((slice.total * cutPct) / 100);
                return (
                  <div
                    key={slice.categoryId}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold flex items-center gap-2 min-w-0 truncate">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="truncate">{slice.name}</span>
                      </span>
                      <span className="tabular-nums text-[var(--text-muted)] shrink-0">
                        <strong>{formatCompactVND(slice.total)}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={0}
                        max={60}
                        step={5}
                        aria-label={`Giảm phần trăm chi tiêu cho ${slice.name}`}
                        value={cutPct}
                        onChange={(e) =>
                          setWhatIfCuts((prev) => ({
                            ...prev,
                            [slice.categoryId]: Number(e.target.value),
                          }))
                        }
                        className="flex-1 cursor-pointer"
                      />
                      <span className="w-12 text-right text-xs font-bold tabular-nums text-blue-600 dark:text-blue-400">
                        -{cutPct}%
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      Dư thêm: +{formatVND(savedMonth)}/tháng (+{formatCompactVND(savedMonth * 12)}/năm)
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
