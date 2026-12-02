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
  ChevronRight,
  Bot,
  Sparkles,
  Lightbulb,
  CalendarClock,
} from "lucide-react";
import { formatVND, getMonthKey, PAYMENT_METHOD_LABELS } from "@/lib/format";
import { isSavingsBucketType } from "@/lib/allocation-engine";
import { useToast } from "@/components/ToastProvider";
import { IconBadge } from "@/components/IconBadge";
import { HealthScoreRing } from "@/components/HealthScoreRing";
import { QuickAIInput } from "@/components/QuickAIInput";
import { DashboardCharts } from "@/components/DashboardCharts";
import { TransactionModal } from "@/components/TransactionModal";
import { TransferModal } from "@/components/TransferModal";
import { ReceiptModal } from "@/components/ReceiptModal";
import type { DashboardResponse } from "@/types/finance";

export default function DashboardPage() {
  const { pushToast } = useToast();
  const [monthKey, setMonthKey] = useState(() => getMonthKey());
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txDefaultType, setTxDefaultType] = useState<"INCOME" | "EXPENSE">(
    "EXPENSE"
  );
  const [transferOpen, setTransferOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);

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

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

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
      <div className="space-y-6 animate-pulse">
        <div className="h-14 w-80 rounded-2xl bg-[var(--bg-subtle)]" />
        <div className="h-32 rounded-[20px] bg-[var(--bg-subtle)]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-[20px] bg-[var(--bg-subtle)]" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="surface-card rounded-[20px] p-8 text-center">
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
    <div className="space-y-6">
      {/* Header Command Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight">
              Tổng quan Tài chính
            </h1>
            <Link
              href="/allocation"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-600/10 text-blue-700 dark:text-blue-300 border border-blue-500/20 hover:bg-blue-600/16 transition-colors duration-200"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {activeMethod.name}
            </Link>
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            Xin chào <strong className="text-[var(--text-primary)]">{data.profile.name}</strong> — Đã qua{" "}
            <span className="tabular-nums font-medium">{kpis.monthTimeRatio}%</span> thời gian tháng, còn{" "}
            <span className="tabular-nums font-medium">{kpis.remainingDays}</span> ngày.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 shadow-xs">
            <label htmlFor="dash-month" className="sr-only">
              Chọn tháng
            </label>
            <input
              id="dash-month"
              type="month"
              value={monthKey}
              onChange={(e) => e.target.value && setMonthKey(e.target.value)}
              className="bg-transparent text-xs font-semibold focus:outline-none cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setTxDefaultType("INCOME");
              setTxModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors duration-200"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Thu nhập
          </button>

          <button
            type="button"
            onClick={() => {
              setTxDefaultType("EXPENSE");
              setTxModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors duration-200"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Chi tiêu
          </button>
        </div>
      </div>

      {/* Quick AI Command Bar */}
      <QuickAIInput
        categories={data.categories}
        buckets={activeMethod.buckets}
        activeMethodName={activeMethod.name}
        onOpenReceipt={() => setReceiptOpen(true)}
        onSaved={handleTransactionSaved}
      />

      {/* Upcoming Recurring Bills 1-Tap Reminder */}
      {data.dueBills && data.dueBills.length > 0 && (
        <section
          aria-label="Hóa đơn định kỳ sắp đến hạn"
          className="surface-card rounded-[20px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-amber-500/35 bg-amber-500/[0.04]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <CalendarClock className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                Có {data.dueBills.length} hóa đơn định kỳ sắp đến hạn tháng này
              </p>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {data.dueBills.map((b) => `${b.name} (${formatVND(b.amount)}, ngày ${b.dayOfMonth})`).join(" · ")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {data.dueBills.slice(0, 2).map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => handlePayDueBill(b)}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
              >
                Ghi nhận {b.name.split(" ")[0]} ({formatVND(b.amount)})
              </button>
            ))}
            <Link
              href="/planning"
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline px-2"
            >
              Xem tất cả
            </Link>
          </div>
        </section>
      )}

      {/* 4 Bento KPI Cards */}
      <section
        aria-label="Chỉ số tài chính chính"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="surface-card surface-card-interactive rounded-[20px] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Tổng Thu Nhập
            </span>
            <span className="h-9 w-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <TrendingUp className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
          </div>
          <p className="text-2xl sm:text-[26px] font-bold tabular-nums tracking-tight mt-3 text-emerald-600 dark:text-emerald-400">
            {formatVND(kpis.totalIncome)}
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1.5 font-medium">
            Mục tiêu: {formatVND(data.profile.monthlyIncomeGoal)}
          </p>
        </div>

        <div className="surface-card surface-card-interactive rounded-[20px] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Tổng Chi Tiêu
            </span>
            <span className="h-9 w-9 rounded-xl bg-blue-600/12 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <TrendingDown className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
          </div>
          <p
            className={`text-2xl sm:text-[26px] font-bold tabular-nums tracking-tight mt-3 ${
              kpis.totalExpense > kpis.totalIncome
                ? "text-rose-600 dark:text-rose-400"
                : "text-[var(--text-primary)]"
            }`}
          >
            {formatVND(kpis.totalExpense)}
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1.5 font-medium">
            Chiếm <strong className="text-[var(--text-primary)]">{expenseRatio}%</strong> tổng thu nhập
          </p>
        </div>

        <div
          className={`surface-card surface-card-interactive rounded-[20px] p-5 flex flex-col justify-between ${
            isUnderSaving ? "border-rose-500/40" : "border-emerald-500/35"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Tỷ Lệ Tiết Kiệm
            </span>
            <span
              className={`h-9 w-9 rounded-xl flex items-center justify-center ${
                isUnderSaving
                  ? "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                  : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
              }`}
            >
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-3">
            <p
              className={`text-2xl sm:text-[26px] font-bold tabular-nums tracking-tight ${
                isUnderSaving
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {kpis.actualSavingsRate}%
            </p>
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              / mục tiêu {kpis.targetSavingsPercent}%
            </span>
          </div>
          <p className="text-xs mt-1.5 font-semibold">
            {isUnderSaving ? (
              <span className="text-rose-600 dark:text-rose-400">
                Thiếu {formatVND(kpis.savingsGap)} ({formatVND(kpis.netSavings)} ròng)
              </span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400">
                Tiết kiệm ròng: {formatVND(kpis.netSavings)}
              </span>
            )}
          </p>
        </div>

        <div className="surface-card surface-card-interactive rounded-[20px] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Hạn Mức An Toàn / Ngày
            </span>
            <span className="h-9 w-9 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Gauge className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
          </div>
          <p className="text-2xl sm:text-[26px] font-bold tabular-nums tracking-tight mt-3">
            {formatVND(kpis.dailySafeToSpend)}
          </p>
          <p className="text-xs text-[var(--text-muted)] mt-1.5 font-medium">
            {kpis.dailyCutNeeded > 0
              ? `Cần giảm ${formatVND(kpis.dailyCutNeeded)}/ngày để đạt ${kpis.targetSavingsPercent}%`
              : `Cho ${kpis.remainingDays} ngày còn lại`}
          </p>
        </div>
      </section>

      {/* Alert Center Banner */}
      {alerts.length > 0 && (
        <section
          aria-label="Trung tâm cảnh báo tài chính"
          className="surface-card rounded-[20px] p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <span className="h-8 w-8 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <span>Trung tâm Cảnh báo Thông minh</span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 tabular-nums">
                    {alerts.length}
                  </span>
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Tự động quét vượt chi, tốc độ đốt tiền &amp; thiếu hụt tiết kiệm
                </p>
              </div>
            </div>
            {alerts.some((a) => !a.isRead) && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-secondary)] transition-colors duration-200"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Đánh dấu đã đọc
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {alerts.map((alert) => {
              const isCritical =
                alert.severity === "CRITICAL" || alert.severity === "DANGER";
              const isWarn = alert.severity === "WARNING";

              const cardStyle = isCritical
                ? "border-rose-500/30 border-l-rose-500 bg-rose-500/[0.06]"
                : isWarn
                  ? "border-amber-500/30 border-l-amber-500 bg-amber-500/[0.06]"
                  : "border-blue-500/25 border-l-blue-500 bg-blue-500/[0.05]";

              const badgeStyle = isCritical
                ? "bg-rose-600 text-white"
                : isWarn
                  ? "bg-amber-500 text-zinc-950"
                  : "bg-blue-600 text-white";

              const Icon = isCritical
                ? AlertOctagon
                : isWarn
                  ? AlertTriangle
                  : Info;

              return (
                <div
                  key={alert.id}
                  className={`rounded-2xl border border-l-4 p-4 flex items-start gap-3 transition-colors ${cardStyle}`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 mt-0.5 ${
                      isCritical
                        ? "text-rose-600 dark:text-rose-400"
                        : isWarn
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-blue-600 dark:text-blue-400"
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
        </section>
      )}

      {/* Buckets Bento Grid */}
      <section aria-label="Các hũ tài chính" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold tracking-tight">
              Các Hũ Tài Chính ({activeMethod.name})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Tự động cập nhật số dư khả dụng khi thu nhập được phân bổ hoặc chi tiêu phát sinh
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTransferOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs font-semibold transition-colors duration-200"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              Chuyển tiền giữa các hũ
            </button>
            <Link
              href="/allocation"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 transition-colors duration-200"
            >
              Đổi phương pháp
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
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
              ? "#10B981"
              : isOver
                ? "#E11D48"
                : isWarn
                  ? "#F59E0B"
                  : bucket.color;

            return (
              <div
                key={bucket.id}
                className={`surface-card surface-card-interactive rounded-[20px] p-4.5 space-y-3.5 ${
                  isOver
                    ? "border-rose-500/50"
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
                      className="h-10 w-10"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold leading-snug">{bucket.name}</h3>
                      <p className="text-xs text-[var(--text-muted)]">
                        Tỷ trọng: <strong className="tabular-nums">{bucket.percentage}%</strong>
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums shrink-0 ${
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
                      ? `Giữ ${formatVND(Math.max(0, remaining))}`
                      : `Đã dùng ${pctUsed}%`}
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="h-2.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${isSav ? (bucket.allocatedAmount > 0 ? 100 : 0) : Math.min(100, pctUsed)}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="text-[var(--text-muted)]">
                    Đã chi:{" "}
                    <strong className="text-[var(--text-primary)]">
                      {formatVND(bucket.spentAmount)}
                    </strong>
                  </span>
                  <span className="text-[var(--text-muted)]">
                    Hạn mức:{" "}
                    <strong className="text-[var(--text-primary)]">
                      {formatVND(bucket.allocatedAmount)}
                    </strong>
                  </span>
                </div>

                <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
                  <span className="text-[var(--text-muted)] font-medium">
                    {remaining < 0 ? "Vượt chi" : "Khả dụng còn lại"}
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      remaining < 0
                        ? "text-rose-600 dark:text-rose-400"
                        : isSav
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-[var(--text-primary)]"
                    }`}
                  >
                    {remaining < 0
                      ? `-${formatVND(Math.abs(remaining))}`
                      : formatVND(remaining)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Charts */}
      <DashboardCharts
        monthlyTrend={data.monthlyTrend}
        categoryBreakdown={data.categoryBreakdown}
      />

      {/* Bottom Row: Recent Transactions & Financial Health Score Ring */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 surface-card rounded-[20px] p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold tracking-tight">
                Giao dịch gần đây
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                8 giao dịch mới nhất trong tháng {monthKey}
              </p>
            </div>
            <Link
              href="/transactions"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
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
              {data.recentTransactions.map((tx) => (
                <li
                  key={tx.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <IconBadge
                      name={tx.category?.icon ?? "Wallet"}
                      color={
                        tx.type === "INCOME"
                          ? "#10B981"
                          : tx.category?.color ?? "#64748B"
                      }
                      size={16}
                      className="h-9 w-9"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {tx.description}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] truncate">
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
                          ? "text-blue-600 dark:text-blue-400"
                          : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {tx.type === "INCOME"
                      ? "+"
                      : tx.type === "EXPENSE"
                        ? "-"
                        : ""}
                    {formatVND(tx.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Financial Health Score Card with Radial Gauge */}
        <section className="lg:col-span-5 surface-card rounded-[20px] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold tracking-tight">
                Điểm Sức khỏe Tài chính
              </h2>
              <Bot
                className="h-5 w-5 text-blue-600 dark:text-blue-400"
                aria-hidden="true"
              />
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
                    <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {healthScore.optimizationSuggestion && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-2">
              <Lightbulb
                className="h-4 w-4 text-amber-500 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{healthScore.optimizationSuggestion}</span>
            </div>
          )}

          <Link
            href="/advisor"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors duration-200"
          >
            <Bot className="h-4 w-4" aria-hidden="true" />
            Hỏi Trợ lý AI ngay
          </Link>
        </section>
      </div>

      {/* Modals */}
      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        onSaved={handleTransactionSaved}
        categories={data.categories}
        activeMethod={activeMethod}
        defaultType={txDefaultType}
      />

      <TransferModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        buckets={activeMethod.buckets}
        onTransferred={handleTransactionSaved}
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
