"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  ArrowLeftRight,
  AlertOctagon,
  AlertTriangle,
  Info,
  CheckCheck,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  Gauge,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Bot,
  Sparkles,
  Lightbulb,
  CalendarClock,
  Camera,
  Eye,
  EyeOff,
  ArrowUpRight,
  ArrowDownLeft,
  X,
} from "lucide-react";
import {
  formatCompactVND,
  formatVND,
  getMonthKey,
  PAYMENT_METHOD_LABELS,
} from "@/lib/format";
import { isSavingsBucketType } from "@/lib/allocation-engine";
import { useToast } from "@/components/ToastProvider";
import { IconBadge } from "@/components/IconBadge";
import { HealthScoreRing } from "@/components/HealthScoreRing";
import { QuickAIInput } from "@/components/QuickAIInput";
import { DashboardCharts } from "@/components/DashboardCharts";
import { TransactionModal } from "@/components/TransactionModal";
import { TransferModal } from "@/components/TransferModal";
import { WalletTransferModal } from "@/components/WalletTransferModal";
import { QuickTemplateModal } from "@/components/QuickTemplateModal";
import { SpendingCalendarCard } from "@/components/SpendingCalendarCard";
import { ReceiptModal } from "@/components/ReceiptModal";
import type {
  DashboardResponse,
  QuickTemplateDTO,
  TransactionDTO,
} from "@/types/finance";

export default function DashboardPage() {
  const { pushToast } = useToast();
  const [monthKey, setMonthKey] = useState(() => getMonthKey());
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [hideBalances, setHideBalances] = useState(false);
  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);

  const shiftMonth = (delta: number) => {
    const [y, m] = monthKey.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonthKey(getMonthKey(d));
  };
  const [monthYear, monthNum] = monthKey.split("-");
  const compactMonthLabel = `T${Number(monthNum)}/${monthYear}`;

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editTx, setEditTx] = useState<TransactionDTO | null>(null);
  const [txDefaultType, setTxDefaultType] = useState<"INCOME" | "EXPENSE">(
    "EXPENSE"
  );
  const [transferOpen, setTransferOpen] = useState(false);
  const [walletTransferOpen, setWalletTransferOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templates, setTemplates] = useState<QuickTemplateDTO[]>([]);
  const [runningTemplateId, setRunningTemplateId] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const saved = localStorage.getItem("finwise_hide_balances");
        if (saved === "1") setHideBalances(true);
      } catch {
        // ignore storage errors
      }

      // Handle PWA home-screen quick shortcuts (?action=expense|income|receipt)
      const params = new URLSearchParams(window.location.search);
      const action = params.get("action");
      if (action === "expense") {
        setEditTx(null);
        setTxDefaultType("EXPENSE");
        setTxModalOpen(true);
      } else if (action === "income") {
        setEditTx(null);
        setTxDefaultType("INCOME");
        setTxModalOpen(true);
      } else if (action === "receipt") {
        setReceiptOpen(true);
      }
      if (action) {
        window.history.replaceState({}, "", "/");
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleHideBalances = () => {
    setHideBalances((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("finwise_hide_balances", next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/dashboard?month=${encodeURIComponent(monthKey)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json: DashboardResponse = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [monthKey]);

  const fetchTemplates = useCallback(async () => {
    const res = await fetch("/api/templates", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setTemplates(json.templates ?? []);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    let cancelled = false;
    async function loadTemplates() {
      const res = await fetch("/api/templates", { cache: "no-store" });
      if (res.ok && !cancelled) {
        const json = await res.json();
        setTemplates(json.templates ?? []);
      }
    }
    void loadTemplates();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleQuickTemplateTap = async (tpl: QuickTemplateDTO) => {
    if (runningTemplateId) return;
    setRunningTemplateId(tpl.id);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: tpl.amount,
          type: tpl.type,
          description: tpl.name,
          categoryId: tpl.categoryId,
          bucketId: tpl.bucketId,
          paymentMethod: tpl.paymentMethod,
          date: new Date().toISOString().slice(0, 10),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        fetchDashboard();
        pushToast({
          tone: "success",
          title: `Đã ghi 1 chạm: ${tpl.name} (${formatCompactVND(tpl.amount)})`,
        });
        const critical = json.alerts?.find(
          (a: { severity: string }) => a.severity === "CRITICAL" || a.severity === "DANGER"
        );
        if (critical) {
          setTimeout(() => {
            pushToast({
              tone: "danger",
              title: critical.title,
              description: critical.message,
            });
          }, 350);
        }
      }
    } finally {
      setRunningTemplateId(null);
    }
  };

  const money = (amount: number, compact = false) => {
    if (hideBalances) return "••••••";
    return compact ? formatCompactVND(amount) : formatVND(amount);
  };

  const handleTransactionSaved = (
    alerts?: Array<{ severity: string; title: string; message: string }>
  ) => {
    fetchDashboard();
    pushToast({
      tone: "success",
      title: "Đã cập nhật sổ thu chi & hũ tài chính",
    });

    if (alerts && alerts.length > 0) {
      const critical = alerts.find(
        (a) => a.severity === "CRITICAL" || a.severity === "DANGER"
      );
      if (critical) {
        setTimeout(() => {
          pushToast({
            tone: "danger",
            title: critical.title,
            description: critical.message,
          });
        }, 350);
      }
    }
  };

  const handleMarkAllRead = async () => {
    await fetch("/api/alerts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true, monthKey }),
    });
    fetchDashboard();
  };

  const handlePayDueBill = async (bill: { id: string; name: string; amount: number }) => {
    const res = await fetch("/api/recurring", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: bill.id, action: "payNow" }),
    });
    if (res.ok) {
      fetchDashboard();
      pushToast({
        tone: "success",
        title: `Đã ghi nhận 1 chạm: ${bill.name} (${formatVND(bill.amount)})`,
      });
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4 sm:space-y-5 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 h-64 rounded-[28px] bg-[var(--bg-subtle)]" />
          <div className="lg:col-span-4 h-64 rounded-[28px] bg-[var(--bg-subtle)]" />
        </div>
        <div className="h-32 rounded-3xl bg-[var(--bg-subtle)]" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="surface-card rounded-3xl p-8 text-center">
        <p className="text-sm text-[var(--text-muted)]">
          Không thể tải dữ liệu bảng điều khiển. Vui lòng thử tải lại trang.
        </p>
      </div>
    );
  }

  const { kpis, activeMethod, alerts, healthScore } = data;
  const isUnderSaving = kpis.savingsGap > 0 && kpis.totalIncome > 0;
  const expenseRatio =
    kpis.totalIncome > 0
      ? Math.round((kpis.totalExpense / kpis.totalIncome) * 100)
      : 0;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Row 1: Modern Asymmetric Bento Grid — Hero Wallet + 4 KPIs (8 cols) | Health Score Pulse (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* Left: Unified Light/Dark Luminous Balance Hero */}
        <section
          aria-label="Tổng quan số dư và chỉ số chính"
          className="lg:col-span-8 rounded-[28px] p-4 sm:p-6 flex flex-col justify-between gap-5 bg-gradient-to-br from-white via-teal-50/55 to-sky-50/75 dark:from-[#0e1926] dark:via-[#102230] dark:to-[#0c1724] border border-teal-500/20 dark:border-teal-400/20 shadow-[0_12px_32px_-12px_rgba(13,148,136,0.16)] dark:shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)] text-[var(--text-primary)]"
        >
          {/* Top Utility Bar */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <Link
                href="/allocation"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold bg-teal-500/12 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-500/25 transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{activeMethod.name}</span>
              </Link>
              <span className="hidden sm:inline text-xs text-[var(--text-muted)]">
                · Xin chào <strong className="text-[var(--text-primary)]">{data.profile.name}</strong>
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="inline-flex items-center rounded-full bg-white/85 dark:bg-white/[0.07] border border-slate-900/10 dark:border-white/12 p-0.5 shadow-xs">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Tháng trước"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] active:scale-95 transition-all"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="px-1.5 text-xs font-bold tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                  {compactMonthLabel}
                </span>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Tháng sau"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] active:scale-95 transition-all"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={toggleHideBalances}
                aria-label={hideBalances ? "Hiện số dư" : "Ẩn số dư"}
                aria-pressed={hideBalances}
                className="h-9 w-9 inline-flex items-center justify-center rounded-full bg-white/85 dark:bg-white/[0.07] border border-slate-900/10 dark:border-white/12 text-[var(--text-secondary)] hover:text-[var(--text-primary)] shadow-xs active:scale-95 transition-all"
              >
                {hideBalances ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Center Balance + Quick Actions */}
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Số dư ròng tháng {monthKey}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${
                    isUnderSaving
                      ? "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25"
                      : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                  }`}
                >
                  {isUnderSaving ? "Cần tiết chế" : "Đạt mục tiêu"}
                </span>
              </div>

              <p className="text-3xl sm:text-[42px] font-extrabold tracking-tight tabular-nums leading-none text-[var(--text-primary)]">
                {kpis.netSavings < 0 && !hideBalances ? "-" : ""}
                {money(Math.abs(kpis.netSavings))}
              </p>

              <div className="flex items-center gap-3 pt-1 max-w-sm">
                <div className="flex-1 h-1.5 rounded-full bg-slate-900/10 dark:bg-white/12 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-teal-500 to-sky-500"
                    style={{ width: `${Math.min(100, kpis.monthTimeRatio)}%` }}
                  />
                </div>
                <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums shrink-0">
                  {kpis.monthTimeRatio}% tháng · còn {kpis.remainingDays} ngày
                </span>
              </div>
            </div>

            {/* 4 Sleek Cohesive Quick Actions */}
            <div className="grid grid-cols-4 items-stretch sm:flex sm:items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditTx(null);
                  setTxDefaultType("EXPENSE");
                  setTxModalOpen(true);
                }}
                className="min-h-[54px] sm:min-h-[44px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1 sm:px-4 py-2 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-[10.5px] sm:text-xs font-bold whitespace-nowrap active:scale-95 transition-all"
              >
                <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Chi tiêu</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditTx(null);
                  setTxDefaultType("INCOME");
                  setTxModalOpen(true);
                }}
                className="min-h-[54px] sm:min-h-[44px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1 sm:px-4 py-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md shadow-emerald-600/25 text-[10.5px] sm:text-xs font-bold whitespace-nowrap active:scale-95 transition-all"
              >
                <ArrowDownLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Thu nhập</span>
              </button>

              <button
                type="button"
                onClick={() => setReceiptOpen(true)}
                className="min-h-[54px] sm:min-h-[44px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1 sm:px-3.5 py-2 rounded-2xl bg-white/85 dark:bg-white/[0.07] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-900/10 dark:border-white/12 text-[var(--text-primary)] text-[10.5px] sm:text-xs font-semibold whitespace-nowrap shadow-xs active:scale-95 transition-all"
              >
                <Camera className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                <span>Quét HĐ</span>
              </button>

              <button
                type="button"
                onClick={() => setTransferOpen(true)}
                className="min-h-[54px] sm:min-h-[44px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1 sm:px-3.5 py-2 rounded-2xl bg-white/85 dark:bg-white/[0.07] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-900/10 dark:border-white/12 text-[var(--text-primary)] text-[10.5px] sm:text-xs font-semibold whitespace-nowrap shadow-xs active:scale-95 transition-all"
              >
                <ArrowLeftRight className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
                <span>Chuyển hũ</span>
              </button>
            </div>
          </div>

          {/* Embedded 4-KPI Bento Metric Strip (2x2 mobile, 4-col desktop — clean, unified) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-1">
            <div className="rounded-2xl p-3 sm:p-3.5 space-y-1 bg-white/85 dark:bg-white/[0.05] border border-slate-900/[0.07] dark:border-white/[0.09] shadow-xs">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Thu nhập
                </span>
                <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              </div>
              <p className="text-base sm:text-lg font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
                {money(kpis.totalIncome, true)}
              </p>
              <p className="text-[10.5px] text-[var(--text-muted)] truncate">
                MT: {money(data.profile.monthlyIncomeGoal, true)}
              </p>
            </div>

            <div className="rounded-2xl p-3 sm:p-3.5 space-y-1 bg-white/85 dark:bg-white/[0.05] border border-slate-900/[0.07] dark:border-white/[0.09] shadow-xs">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Chi tiêu
                </span>
                <TrendingDown className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
              </div>
              <p
                className={`text-base sm:text-lg font-extrabold tabular-nums truncate ${
                  kpis.totalExpense > kpis.totalIncome
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-[var(--text-primary)]"
                }`}
              >
                {money(kpis.totalExpense, true)}
              </p>
              <p className="text-[10.5px] text-[var(--text-muted)] truncate">
                Chiếm <strong className="text-[var(--text-primary)]">{expenseRatio}%</strong> thu
              </p>
            </div>

            <div className="rounded-2xl p-3 sm:p-3.5 space-y-1 bg-white/85 dark:bg-white/[0.05] border border-slate-900/[0.07] dark:border-white/[0.09] shadow-xs">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Tiết kiệm
                </span>
                <ShieldCheck
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isUnderSaving
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                  aria-hidden="true"
                />
              </div>
              <p
                className={`text-base sm:text-lg font-extrabold tabular-nums truncate ${
                  isUnderSaving
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {kpis.actualSavingsRate}%{" "}
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                  /{kpis.targetSavingsPercent}%
                </span>
              </p>
              <p className="text-[10.5px] font-semibold truncate">
                {isUnderSaving ? (
                  <span className="text-rose-600 dark:text-rose-400">
                    Thiếu {money(kpis.savingsGap, true)}
                  </span>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Đạt chuẩn
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-2xl p-3 sm:p-3.5 space-y-1 bg-white/85 dark:bg-white/[0.05] border border-slate-900/[0.07] dark:border-white/[0.09] shadow-xs">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  An toàn/Ngày
                </span>
                <Gauge className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              </div>
              <p className="text-base sm:text-lg font-extrabold tabular-nums text-[var(--text-primary)] truncate">
                {money(kpis.dailySafeToSpend, true)}
              </p>
              <p className="text-[10.5px] text-[var(--text-muted)] truncate">
                {kpis.dailyCutNeeded > 0
                  ? `Giảm ${money(kpis.dailyCutNeeded, true)}/ngày`
                  : `${kpis.remainingDays} ngày tới`}
              </p>
            </div>
          </div>
        </section>

        {/* Right (Desktop): Compact Financial Health Pulse Bento Card */}
        <section
          aria-label="Điểm sức khỏe tài chính"
          className="hidden lg:flex lg:col-span-4 surface-card rounded-[28px] p-5 flex-col justify-between gap-4"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold tracking-tight">
                Sức khỏe Tài chính
              </h2>
              <span className="h-8 w-8 rounded-xl bg-teal-500/12 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <Bot className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
            </div>

            <HealthScoreRing
              score={healthScore.totalScore}
              grade={healthScore.grade}
              size={102}
            />

            <div className="space-y-2">
              {Object.values(healthScore.pillars).map((p) => {
                const pct = Math.round((p.score / p.max) * 100);
                return (
                  <div key={p.label} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--text-secondary)] font-medium">
                        {p.label}
                      </span>
                      <span className="font-bold tabular-nums">
                        {p.score}/{p.max}đ
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-teal-500 to-sky-500 transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <Link
            href="/advisor"
            className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-xs font-bold active:scale-[0.98] transition-all"
          >
            <Bot className="h-4 w-4" aria-hidden="true" />
            Hỏi Trợ lý AI ngay
          </Link>
        </section>
      </div>

      {/* Row 2: Quick AI Spotlight Command Bar */}
      <QuickAIInput
        categories={data.categories}
        buckets={activeMethod.buckets}
        activeMethodName={activeMethod.name}
        onOpenReceipt={() => setReceiptOpen(true)}
        onSaved={handleTransactionSaved}
      />

      {/* Row 2.2: 1-Tap Quick Templates Bar */}
      {templates.length > 0 && (
        <section aria-label="Ghi nhanh 1 chạm" className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 pb-0.5 sm:flex-wrap">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] shrink-0">
            1 chạm:
          </span>
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              disabled={runningTemplateId === tpl.id}
              onClick={() => handleQuickTemplateTap(tpl)}
              className="shrink-0 min-h-[38px] inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] hover:border-teal-500/40 shadow-xs text-xs font-semibold active:scale-95 transition-all disabled:opacity-50"
            >
              <IconBadge
                name={tpl.icon || "Sparkles"}
                color={tpl.color || "#0D9488"}
                size={13}
                className="h-5 w-5 rounded-md"
              />
              <span>{tpl.name}</span>
              <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                {formatCompactVND(tpl.amount)}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setTemplateModalOpen(true)}
            className="shrink-0 min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-dashed border-[var(--border-strong)] text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/10 active:scale-95 transition-all"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tùy chỉnh</span>
          </button>
        </section>
      )}

      {/* Row 2.5: Multi-Wallet Real Balance Strip */}
      {data.wallets && data.wallets.length > 0 && (
        <section aria-label="Số dư các ví thanh toán" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-bold tracking-tight">
                Số Dư Theo Ví
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">
                Tự động cộng trừ theo từng phương thức thanh toán
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setWalletTransferOpen(true)}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs font-semibold active:scale-95 transition-all"
              >
                <ArrowLeftRight className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                <span>Chuyển ví</span>
              </button>
              <Link
                href="/settings#wallets"
                className="min-h-[36px] inline-flex items-center gap-0.5 px-2 py-1 rounded-xl text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-500/10 transition-colors"
              >
                Chỉnh
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 overflow-x-auto sm:overflow-visible snap-x snap-mandatory no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 pb-0.5">
            {data.wallets.map((w) => {
              const netMonth = w.monthIncome - w.monthExpense;
              return (
                <Link
                  key={w.id}
                  href={`/transactions?walletId=${encodeURIComponent(w.id)}`}
                  className="min-w-[66vw] sm:min-w-0 snap-start surface-card surface-card-interactive rounded-2xl p-3.5 flex flex-col justify-between gap-2 active:scale-[0.98] transition-transform"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <IconBadge
                        name={w.icon}
                        color={w.color}
                        size={15}
                        className="h-8 w-8 rounded-xl shrink-0"
                      />
                      <span className="text-xs font-bold truncate">
                        {w.name}
                      </span>
                    </div>
                    <span
                      className={`text-[10.5px] font-bold tabular-nums shrink-0 ${
                        netMonth >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {netMonth > 0 ? "+" : netMonth < 0 ? "-" : ""}
                      {money(Math.abs(netMonth), true)}
                    </span>
                  </div>
                  <p
                    className={`text-base sm:text-lg font-extrabold tabular-nums truncate ${
                      w.currentBalance < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-[var(--text-primary)]"
                    }`}
                  >
                    {w.currentBalance < 0 && !hideBalances ? "-" : ""}
                    {money(Math.abs(w.currentBalance))}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Upcoming Credit Card / Debt Statement & Due Date Reminder */}
      {data.dueCards && data.dueCards.length > 0 && (
        <section
          aria-label="Thẻ tín dụng và công nợ sắp đến hạn"
          className="surface-card rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-sky-500/35 bg-sky-500/[0.04]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-10 w-10 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <CalendarClock className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-sky-900 dark:text-sky-200">
                Có {data.dueCards.length} thẻ tín dụng / công nợ sắp tới kỳ sao kê hoặc hạn trả
              </p>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {data.dueCards
                  .map(
                    (c) =>
                      `${c.title} (${formatCompactVND(c.remainingAmount)}${c.dueDay ? `, hạn ngày ${c.dueDay}` : c.statementDay ? `, sao kê ngày ${c.statementDay}` : ""})`
                  )
                  .join(" · ")}
              </p>
            </div>
          </div>
          <Link
            href="/planning"
            className="min-h-[38px] inline-flex items-center justify-center px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shrink-0"
          >
            Xem công nợ
          </Link>
        </section>
      )}

      {/* Upcoming Recurring Bills 1-Tap Reminder */}
      {data.dueBills && data.dueBills.length > 0 && (
        <section
          aria-label="Hóa đơn định kỳ sắp đến hạn"
          className="surface-card rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-amber-500/35 bg-amber-500/[0.04]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-10 w-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <CalendarClock className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                Có {data.dueBills.length} hóa đơn định kỳ sắp đến hạn
              </p>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {data.dueBills
                  .map((b) => `${b.name} (${formatCompactVND(b.amount)}, ngày ${b.dayOfMonth})`)
                  .join(" · ")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {data.dueBills.slice(0, 2).map((b) => {
              const shortBill = b.name.replace(/^Gói\s+/i, "").split(/[+&]/)[0].trim().slice(0, 14);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handlePayDueBill(b)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm text-xs font-semibold active:scale-95 transition-all"
                >
                  Ghi nhận {shortBill} ({formatCompactVND(b.amount)})
                </button>
              );
            })}
            <Link
              href="/planning"
              className="min-h-[38px] inline-flex items-center text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline px-2"
            >
              Xem tất cả
            </Link>
          </div>
        </section>
      )}

      {/* Alert Center Banner */}
      {alerts.length > 0 && (
        <section
          aria-label="Trung tâm cảnh báo tài chính"
          className="surface-card rounded-3xl p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-9 w-9 rounded-2xl bg-rose-500/14 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <span>Cảnh báo Thông minh</span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 tabular-nums">
                    {alerts.length}
                  </span>
                </h2>
                <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">
                  Quét vượt chi, tốc độ đốt tiền &amp; thiếu hụt tiết kiệm
                </p>
              </div>
            </div>
            {alerts.some((a) => !a.isRead) && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-secondary)] active:scale-95 transition-all"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Đã đọc
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {(showAllAlerts ? alerts : alerts.slice(0, 2)).map((alert) => {
              const isCritical =
                alert.severity === "CRITICAL" || alert.severity === "DANGER";
              const isWarn = alert.severity === "WARNING";

              const cardStyle = isCritical
                ? "border-rose-500/30 border-l-rose-500 bg-rose-500/[0.06]"
                : isWarn
                  ? "border-amber-500/30 border-l-amber-500 bg-amber-500/[0.06]"
                  : "border-sky-500/25 border-l-sky-500 bg-sky-500/[0.05]";

              const badgeStyle = isCritical
                ? "bg-rose-600 text-white"
                : isWarn
                  ? "bg-amber-500 text-zinc-950"
                  : "bg-sky-600 text-white";

              const Icon = isCritical
                ? AlertOctagon
                : isWarn
                  ? AlertTriangle
                  : Info;

              return (
                <div
                  key={alert.id}
                  className={`rounded-2xl border border-l-4 p-3.5 sm:p-4 flex items-start gap-3 transition-colors ${cardStyle}`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 mt-0.5 ${
                      isCritical
                        ? "text-rose-600 dark:text-rose-400"
                        : isWarn
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-sky-600 dark:text-sky-400"
                    }`}
                    aria-hidden="true"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold leading-snug text-[var(--text-primary)]">
                        {alert.title}
                      </p>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0 ${badgeStyle}`}
                      >
                        {alert.severity}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {alert.message}
                    </p>
                    {alert.actionHint && (
                      <p className="inline-flex items-start gap-1.5 text-[11px] font-semibold text-[var(--text-primary)] pt-1">
                        <Lightbulb
                          className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{alert.actionHint}</span>
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {alerts.length > 2 && (
            <button
              type="button"
              onClick={() => setShowAllAlerts((v) => !v)}
              aria-expanded={showAllAlerts}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-secondary)] active:scale-[0.99] transition-all"
            >
              {showAllAlerts ? (
                <>
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  Thu gọn cảnh báo
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  Xem thêm {alerts.length - 2} cảnh báo khác
                </>
              )}
            </button>
          )}
        </section>
      )}

      {/* Row 3: Buckets Bento Grid — Horizontal Snap Carousel on Mobile, Bento Grid on Desktop */}
      <section aria-label="Các hũ tài chính" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold tracking-tight">
              Các Hũ Tài Chính ({activeMethod.name})
            </h2>
            <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">
              <span className="md:hidden">Vuốt ngang xem từng hũ · </span>
              Tự động cập nhật số dư khi thu/chi phát sinh
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTransferOpen(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs font-semibold active:scale-95 transition-all"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              Chuyển hũ
            </button>
            <Link
              href="/allocation"
              className="min-h-[38px] inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-500/10 transition-colors"
            >
              Đổi PP
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="flex md:grid md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar -mx-3.5 px-3.5 md:mx-0 md:px-0 pb-1">
          {activeMethod.buckets.map((bucket) => {
            const remaining = bucket.allocatedAmount - bucket.spentAmount;
            const pctUsed =
              bucket.allocatedAmount > 0
                ? Math.round((bucket.spentAmount / bucket.allocatedAmount) * 100)
                : 0;
            const isSav = isSavingsBucketType(bucket.bucketType);
            const isOver = !isSav && pctUsed >= 100;
            const isWarn = !isSav && pctUsed >= 80 && pctUsed < 100;

            const barColor = isSav
              ? "#0D9488"
              : isOver
                ? "#E11D48"
                : isWarn
                  ? "#F59E0B"
                  : bucket.color;

            return (
              <Link
                key={bucket.id}
                href={`/transactions?bucketId=${encodeURIComponent(bucket.id)}`}
                className={`min-w-[82vw] sm:min-w-[300px] md:min-w-0 snap-start surface-card surface-card-interactive rounded-3xl p-4 sm:p-5 space-y-3.5 block active:scale-[0.99] transition-transform ${
                  isOver
                    ? "border-rose-500/45"
                    : isWarn
                      ? "border-amber-500/45"
                      : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <IconBadge
                      name={bucket.icon}
                      color={bucket.color}
                      size={18}
                      className="h-10 w-10 rounded-2xl"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold leading-snug truncate">
                        {bucket.name}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)]">
                        Tỷ trọng: <strong className="tabular-nums">{bucket.percentage}%</strong>
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                      isOver
                        ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        : isWarn
                          ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          : isSav
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {isSav
                      ? `Giữ ${money(Math.max(0, remaining), true)}`
                      : `Dùng ${pctUsed}%`}
                  </span>
                </div>

                {/* Sleek Progress Bar */}
                <div className="h-2.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${isSav ? (bucket.allocatedAmount > 0 ? 100 : 0) : Math.min(100, pctUsed)}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[var(--text-muted)]">
                    Chi:{" "}
                    <strong className="text-[var(--text-primary)]">
                      {money(bucket.spentAmount, true)}
                    </strong>
                  </span>
                  <span className="text-[var(--text-muted)]">
                    Hạn mức:{" "}
                    <strong className="text-[var(--text-primary)]">
                      {money(bucket.allocatedAmount, true)}
                    </strong>
                  </span>
                </div>

                <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
                  <span className="text-[var(--text-muted)] font-medium">
                    {remaining < 0 ? "Vượt chi" : "Khả dụng"}
                  </span>
                  <span
                    className={`font-extrabold tabular-nums ${
                      remaining < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : isSav
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-[var(--text-primary)]"
                    }`}
                  >
                    {remaining < 0 && !hideBalances ? "-" : ""}
                    {money(Math.abs(remaining))}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Row 4: Interactive Gradient Charts */}
      <DashboardCharts
        monthlyTrend={data.monthlyTrend}
        categoryBreakdown={data.categoryBreakdown}
      />

      {/* Row 4.5: Spending Heatmap Calendar, No-Spend Streak, MoM Insights & PDF Report */}
      <SpendingCalendarCard monthKey={monthKey} hideBalances={hideBalances} />

      {/* Row 5: Recent Transactions (Full Width on Desktop, Paired with Health Card on Mobile) */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5">
        <section className="surface-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3.5 sm:mb-4">
            <div>
              <h2 className="text-sm sm:text-base font-bold tracking-tight">
                Giao dịch gần đây
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">
                8 giao dịch mới nhất tháng {monthKey}
              </p>
            </div>
            <Link
              href="/transactions"
              className="min-h-[38px] inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline px-2"
            >
              Xem tất cả
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {data.recentTransactions.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-8 text-center">
              Chưa có giao dịch nào trong tháng này.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {data.recentTransactions.map((tx) => {
                const canEdit = tx.type !== "TRANSFER";
                return (
                  <li key={tx.id}>
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => {
                        if (!canEdit) return;
                        setEditTx(tx);
                        setTxModalOpen(true);
                      }}
                      className="w-full text-left py-3 flex items-center justify-between gap-3 rounded-xl px-1.5 -mx-1.5 hover:bg-[var(--bg-subtle)]/50 active:scale-[0.99] transition-all disabled:cursor-default"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <IconBadge
                          name={tx.category?.icon ?? "Wallet"}
                          color={
                            tx.type === "INCOME"
                              ? "#059669"
                              : tx.category?.color ?? "#64748B"
                          }
                          size={16}
                          className="h-10 w-10 rounded-2xl"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">
                            {tx.description}
                          </p>
                          <p className="text-[11px] sm:text-xs text-[var(--text-muted)] truncate">
                            {new Date(tx.date).toLocaleDateString("vi-VN")} ·{" "}
                            {tx.category?.name ??
                              (tx.type === "TRANSFER" ? "Chuyển quỹ" : "Khác")}{" "}
                            · {PAYMENT_METHOD_LABELS[tx.paymentMethod] ?? tx.paymentMethod}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-sm font-bold tabular-nums shrink-0 ${
                          tx.type === "INCOME"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : tx.type === "TRANSFER"
                              ? "text-sky-600 dark:text-sky-400"
                              : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {!hideBalances && (tx.type === "INCOME" ? "+" : tx.type === "EXPENSE" ? "-" : "")}
                        {money(tx.amount)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Mobile-Only Health Score Card (Desktop already shows it in top Bento Row 1!) */}
        <section className="lg:hidden surface-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-bold tracking-tight">
                Điểm Sức khỏe Tài chính
              </h2>
              <span className="h-8 w-8 rounded-xl bg-teal-500/12 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <Bot className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
            </div>

            <HealthScoreRing
              score={healthScore.totalScore}
              grade={healthScore.grade}
            />

            <div className="space-y-2.5 pt-1">
              {Object.values(healthScore.pillars).map((p) => {
                const pct = Math.round((p.score / p.max) * 100);
                return (
                  <div key={p.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)] font-medium">
                        {p.label}
                      </span>
                      <span className="font-bold tabular-nums">
                        {p.score}/{p.max}đ
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-teal-500 to-sky-500 transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {healthScore.optimizationSuggestion && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-2">
              <Lightbulb
                className="h-4 w-4 text-amber-500 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{healthScore.optimizationSuggestion}</span>
            </div>
          )}

          <Link
            href="/advisor"
            className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-sm font-semibold active:scale-[0.98] transition-all"
          >
            <Bot className="h-4 w-4" aria-hidden="true" />
            Hỏi Trợ lý AI ngay
          </Link>
        </section>
      </div>

      {/* Mobile Floating Speed-Dial Quick-Add Menu */}
      {fabOpen && (
        <div
          aria-hidden="true"
          onClick={() => setFabOpen(false)}
          className="md:hidden fixed inset-0 z-20 bg-slate-950/35 backdrop-blur-[2px]"
        />
      )}
      <div
        style={{ bottom: "calc(5.25rem + env(safe-area-inset-bottom, 0px))" }}
        className="md:hidden fixed right-4 z-30 flex flex-col items-end gap-2.5"
      >
        {fabOpen && (
          <div className="flex flex-col items-end gap-2 mb-1">
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                setReceiptOpen(true);
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-[var(--bg-surface-solid)] border border-[var(--border-strong)] shadow-lg text-xs font-bold text-[var(--text-primary)] active:scale-95 transition-transform"
            >
              <Camera className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <span>Quét hóa đơn</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                setEditTx(null);
                setTxDefaultType("INCOME");
                setTxModalOpen(true);
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg text-xs font-bold active:scale-95 transition-transform"
            >
              <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
              <span>Ghi thu nhập</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                setEditTx(null);
                setTxDefaultType("EXPENSE");
                setTxModalOpen(true);
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-lg text-xs font-bold active:scale-95 transition-transform"
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              <span>Ghi chi tiêu</span>
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setFabOpen((v) => !v)}
          aria-expanded={fabOpen}
          aria-label={fabOpen ? "Đóng menu ghi nhanh" : "Mở menu ghi nhanh giao dịch"}
          className={`h-14 w-14 rounded-2xl text-white shadow-lg flex items-center justify-center active:scale-95 transition-all ${
            fabOpen
              ? "bg-slate-800 dark:bg-slate-700 shadow-slate-900/35"
              : "bg-gradient-to-r from-teal-600 to-sky-600 shadow-teal-600/35"
          }`}
        >
          {fabOpen ? (
            <X className="h-6 w-6 stroke-[2.5]" aria-hidden="true" />
          ) : (
            <Plus className="h-6 w-6 stroke-[2.5]" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Modals */}
      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditTx(null);
        }}
        onSaved={handleTransactionSaved}
        categories={data.categories}
        activeMethod={activeMethod}
        wallets={data.wallets}
        editTx={editTx}
        defaultType={txDefaultType}
      />

      <TransferModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        buckets={activeMethod.buckets}
        onTransferred={handleTransactionSaved}
      />

      <WalletTransferModal
        open={walletTransferOpen}
        onClose={() => setWalletTransferOpen(false)}
        wallets={data.wallets ?? []}
        onTransferred={() => {
          fetchDashboard();
          pushToast({
            tone: "success",
            title: "Đã chuyển tiền giữa các ví thành công",
          });
        }}
      />

      <QuickTemplateModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        templates={templates}
        categories={data.categories}
        onUpdated={fetchTemplates}
      />

      <ReceiptModal
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        categories={data.categories}
        buckets={activeMethod.buckets}
        onSaved={handleTransactionSaved}
      />
    </div>
  );
}
