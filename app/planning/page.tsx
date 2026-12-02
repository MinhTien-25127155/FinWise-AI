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

interface RecurringBillDTO {
  id: string;
  name: string;
  amount: number;
  type: "EXPENSE" | "INCOME";
  dayOfMonth: number;
  paymentMethod: string;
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

  const [bills, setBills] = useState<RecurringBillDTO[]>([]);
  const [goals, setGoals] = useState<SavingsGoalDTO[]>([]);
  const [debts, setDebts] = useState<DebtRecordDTO[]>([]);
  const [forecast, setForecast] = useState<ForecastResult | null>(null);

  // Recurring form
  const [billName, setBillName] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [billDay, setBillDay] = useState("5");
  const [billType, setBillType] = useState<"EXPENSE" | "INCOME">("EXPENSE");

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
      const [bRes, gRes, dRes, fRes] = await Promise.all([
        fetch("/api/recurring", { cache: "no-store" }),
        fetch("/api/goals", { cache: "no-store" }),
        fetch("/api/debts", { cache: "no-store" }),
        fetch(`/api/forecast?month=${getMonthKey()}`, { cache: "no-store" }),
      ]);
      if (cancelled) return;
      if (bRes.ok) setBills((await bRes.json()).bills ?? []);
      if (gRes.ok) setGoals((await gRes.json()).goals ?? []);
      if (dRes.ok) setDebts((await dRes.json()).records ?? []);
      if (fRes.ok) setForecast((await fRes.json()).forecast ?? null);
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
      }),
    });
    if (res.ok) {
      setBillName("");
      setBillAmount("");
      setReloadSeq((s) => s + 1);
      pushToast({ tone: "success", title: "Đã thêm hóa đơn định kỳ" });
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
      setReloadSeq((s) => s + 1);
      pushToast({ tone: "success", title: "Đã tạo mục tiêu tiết kiệm mới" });
    }
  };

  const handleContributeGoal = async (goalId: string) => {
    const raw = Number(contributeInputs[goalId] || 0);
    if (raw <= 0) return;
    const res = await fetch("/api/goals", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: goalId, action: "contribute", amount: raw }),
    });
    if (res.ok) {
      setContributeInputs((prev) => ({ ...prev, [goalId]: "" }));
      setReloadSeq((s) => s + 1);
      pushToast({ tone: "success", title: `Đã nạp +${formatVND(raw)} vào mục tiêu!` });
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
      setReloadSeq((s) => s + 1);
      pushToast({ tone: "success", title: "Đã thêm bản ghi thẻ / công nợ" });
    }
  };

  const handleSettleDebt = async (id: string) => {
    const res = await fetch("/api/debts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "settle" }),
    });
    if (res.ok) {
      setReloadSeq((s) => s + 1);
      pushToast({ tone: "success", title: "Đã đánh dấu tất toán hoàn toàn!" });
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

  const TABS: Array<{ key: TabKey; label: string; Icon: typeof Target }> = [
    { key: "recurring", label: "Hóa đơn Định kỳ", Icon: CalendarClock },
    { key: "goals", label: "Mục tiêu & Quỹ Khẩn cấp", Icon: Target },
    { key: "debts", label: "Thẻ tín dụng & Công nợ", Icon: CreditCard },
    { key: "forecast", label: "Dự báo & What-If", Icon: TrendingUp },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight">
          Kế Hoạch, Mục Tiêu &amp; Dự Báo Tài Chính
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Quản lý hóa đơn định kỳ, tích lũy mục tiêu, theo dõi thẻ tín dụng/trả góp và mô phỏng kịch bản What-If.
        </p>
      </div>

      {/* Tab Strip */}
      <div
        role="tablist"
        aria-label="Công cụ lập kế hoạch tài chính"
        className="flex flex-wrap gap-2 p-1.5 rounded-2xl surface-card"
      >
        {TABS.map(({ key, label, Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(key)}
              className={`flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors duration-200 ${
                active
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: RECURRING BILLS */}
      {tab === "recurring" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            {bills.length === 0 ? (
              <div className="surface-card rounded-[20px] p-8 text-center text-sm text-[var(--text-muted)]">
                Chưa có hóa đơn định kỳ nào. Hãy thêm tiền nhà, điện nước, Internet hoặc lương cố định!
              </div>
            ) : (
              bills.map((bill) => (
                <div
                  key={bill.id}
                  className={`surface-card rounded-[20px] p-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    bill.isDueSoon ? "border-amber-500/45" : ""
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold">{bill.name}</span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                        Ngày {bill.dayOfMonth} hàng tháng
                      </span>
                      {bill.isPaidThisMonth ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          Đã ghi nhận tháng này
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

                  <div className="flex items-center gap-2.5 shrink-0">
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
                    {!bill.isPaidThisMonth && (
                      <button
                        type="button"
                        onClick={() => handlePayNow(bill)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Ghi nhận 1 chạm
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteBill(bill.id)}
                      aria-label={`Xóa ${bill.name}`}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddBill}
            className="lg:col-span-5 surface-card rounded-[20px] p-5 space-y-4 h-fit"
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
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-sm"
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
                  required
                  min={1000}
                  placeholder="280000"
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="rb-day" className="block text-xs font-semibold mb-1">
                  Ngày hàng tháng (1–31)
                </label>
                <input
                  id="rb-day"
                  type="number"
                  min={1}
                  max={31}
                  value={billDay}
                  onChange={(e) => setBillDay(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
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
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm"
              >
                <option value="EXPENSE">Chi tiêu định kỳ (Hóa đơn)</option>
                <option value="INCOME">Thu nhập định kỳ (Lương)</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Lưu khoản định kỳ
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: SAVINGS GOALS & EMERGENCY FUND */}
      {tab === "goals" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            {goals.map((g) => (
              <div
                key={g.id}
                className={`surface-card rounded-[20px] p-5 space-y-3.5 ${
                  g.isEmergencyFund ? "border-emerald-500/40" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {g.isEmergencyFund && (
                        <ShieldCheck
                          className="h-4.5 w-4.5 text-emerald-500 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <h3 className="text-base font-bold">{g.name}</h3>
                      {g.isEmergencyFund && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          Quỹ Khẩn Cấp
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Đóng góp dự kiến: <strong>{formatVND(g.monthlyContribution)}/tháng</strong>
                      {g.projectedCompletionMonth && g.remaining > 0
                        ? ` · Dự kiến đạt vào ${g.projectedCompletionMonth} (${g.monthsRemaining} tháng)`
                        : g.remaining === 0
                          ? " · Đã hoàn thành mục tiêu!"
                          : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {g.progressPct}%
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteGoal(g.id)}
                      aria-label={`Xóa mục tiêu ${g.name}`}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600"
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
                    Đã tích lũy: <strong>{formatVND(g.currentAmount)}</strong> /{" "}
                    {formatVND(g.targetAmount)}
                  </span>
                  <span className="text-[var(--text-muted)]">
                    Còn thiếu: <strong>{formatVND(g.remaining)}</strong>
                  </span>
                </div>

                {g.remaining > 0 && (
                  <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <input
                      type="number"
                      min={10000}
                      step={100000}
                      placeholder="Nhập số tiền nạp thêm (VNĐ)..."
                      value={contributeInputs[g.id] ?? ""}
                      onChange={(e) =>
                        setContributeInputs((prev) => ({
                          ...prev,
                          [g.id]: e.target.value,
                        }))
                      }
                      className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-1.5 text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => handleContributeGoal(g.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      + Nạp tiền
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddGoal}
            className="lg:col-span-5 surface-card rounded-[20px] p-5 space-y-4 h-fit"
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
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-sm"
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
                  required
                  min={100000}
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="g-cur" className="block text-xs font-semibold mb-1">
                  Đã có sẵn
                </label>
                <input
                  id="g-cur"
                  type="number"
                  min={0}
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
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
                min={0}
                value={goalMonthly}
                onChange={(e) => setGoalMonthly(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={goalEmergency}
                onChange={(e) => setGoalEmergency(e.target.checked)}
              />
              Đánh dấu là Quỹ Khẩn cấp ưu tiên
            </label>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Thêm mục tiêu
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: CREDIT CARDS, INSTALLMENTS & DEBTS */}
      {tab === "debts" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            {debts.map((d) => {
              const badge = DEBT_KIND_LABELS[d.kind] ?? DEBT_KIND_LABELS.LENT;
              return (
                <div
                  key={d.id}
                  className={`surface-card rounded-[20px] p-4.5 space-y-2.5 ${
                    d.status === "SETTLED" ? "opacity-65" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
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
                        {d.dueDay ? `Hạn thanh toán ngày ${d.dueDay}` : ""}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold tabular-nums">
                        Còn {formatVND(d.remainingAmount)}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        Tổng: {formatVND(d.totalAmount)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                    <span className="text-xs text-[var(--text-secondary)]">
                      {d.monthlyPayment > 0
                        ? `Trả hàng tháng: ${formatVND(d.monthlyPayment)}`
                        : d.note || "Ghi nhớ công nợ"}
                    </span>
                    <div className="flex items-center gap-2">
                      {d.status !== "SETTLED" && (
                        <button
                          type="button"
                          onClick={() => handleSettleDebt(d.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Đã tất toán
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteDebt(d.id)}
                        aria-label={`Xóa ${d.title}`}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleAddDebt}
            className="lg:col-span-5 surface-card rounded-[20px] p-5 space-y-3.5 h-fit"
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
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm"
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
                placeholder="VD: Thẻ Visa VIB, Trả góp laptop, Ứng tiền lẩu..."
                value={debtTitle}
                onChange={(e) => setDebtTitle(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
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
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="d-total" className="block text-xs font-semibold mb-1">
                  Số tiền (VNĐ)
                </label>
                <input
                  id="d-total"
                  type="number"
                  required
                  min={1000}
                  value={debtTotal}
                  onChange={(e) => setDebtTotal(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="d-mon" className="block text-xs font-semibold mb-1">
                  Trả/tháng
                </label>
                <input
                  id="d-mon"
                  type="number"
                  min={0}
                  value={debtMonthly}
                  onChange={(e) => setDebtMonthly(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="d-st" className="block text-xs font-semibold mb-1">
                  Ngày sao kê
                </label>
                <input
                  id="d-st"
                  type="number"
                  min={1}
                  max={31}
                  value={debtStatementDay}
                  onChange={(e) => setDebtStatementDay(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="d-due" className="block text-xs font-semibold mb-1">
                  Hạn trả
                </label>
                <input
                  id="d-due"
                  type="number"
                  min={1}
                  max={31}
                  value={debtDueDay}
                  onChange={(e) => setDebtDueDay(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Lưu bản ghi
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: END-OF-MONTH FORECAST & WHAT-IF SIMULATOR */}
      {tab === "forecast" && forecast && (
        <div className="space-y-5">
          {/* Forecast KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="surface-card rounded-[20px] p-4.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Số dư ròng hiện tại (Ngày {forecast.currentDay})
              </span>
              <p className="text-2xl font-bold tabular-nums mt-2">
                {formatVND(forecast.currentNetBalance)}
              </p>
            </div>
            <div className="surface-card rounded-[20px] p-4.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Dự phóng số dư cuối tháng
              </span>
              <p
                className={`text-2xl font-bold tabular-nums mt-2 ${
                  forecast.willMeetSavingsTarget
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {formatVND(forecast.projectedMonthEndBalance)}
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Mục tiêu giữ lại: {formatVND(forecast.targetSavingsAmount)}
              </p>
            </div>
            <div className="surface-card rounded-[20px] p-4.5 border-emerald-500/35">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Kịch bản What-If (1 năm)
              </span>
              <p className="text-2xl font-bold tabular-nums mt-2 text-emerald-600 dark:text-emerald-400">
                +{formatVND(whatIfSavings.yearlyExtra)}
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Tiết kiệm thêm +{formatVND(whatIfSavings.monthlyExtra)}/tháng
              </p>
            </div>
          </div>

          {/* Cashflow Projection AreaChart */}
          <div className="surface-card rounded-[20px] p-5">
            <div className="mb-4">
              <h2 className="text-base font-bold">
                Biểu đồ Dự phóng Dòng tiền Cuối tháng ({forecast.monthKey})
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Đường xanh dương: số dư thực tế · Đường nét đứt cam: dự phóng đến ngày {forecast.totalDays} · Đường xanh lá: sàn mục tiêu tiết kiệm
              </p>
            </div>
            <div className="h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  data={forecast.dailySeries}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border-subtle)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                    interval={2}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactVND(Number(v))}
                    tick={{ fill: "var(--text-muted)", fontSize: 11 }}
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
                      value: "Mục tiêu tiết kiệm",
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
          <div className="surface-card rounded-[20px] p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="h-5 w-5 text-blue-600" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold">
                  Mô phỏng &quot;What-If&quot; — Thử cắt giảm chi tiêu theo danh mục
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Kéo thanh trượt để xem nếu tiết chế mỗi nhóm chi thì sau 1 tháng và 1 năm bạn dư thêm bao nhiêu tiền
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {forecast.categorySlices.slice(0, 6).map((slice) => {
                const cutPct = whatIfCuts[slice.categoryId] ?? 0;
                const savedMonth = Math.round((slice.total * cutPct) / 100);
                return (
                  <div
                    key={slice.categoryId}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: slice.color }}
                        />
                        {slice.name}
                      </span>
                      <span className="tabular-nums text-[var(--text-muted)]">
                        Đang chi: <strong>{formatVND(slice.total)}</strong>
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
                      Dư thêm: +{formatVND(savedMonth)}/tháng (+{formatVND(savedMonth * 12)}/năm)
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
