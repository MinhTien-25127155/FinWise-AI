// c:/Users/PC/AppForSelf/FinWise-AI/app/report/page.tsx
// TypeScript / React Client Page / Next.js / FinWise AI — Printable Monthly PDF Report

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Printer, ArrowLeft, WalletCards } from "lucide-react";
import { formatVND, getMonthKey } from "@/lib/format";
import type { DashboardResponse } from "@/types/finance";
import type {
  MoMInsightsResult,
  SpendingCalendarResult,
  TagSummaryItem,
} from "@/lib/insights-engine";

interface InsightsReport {
  monthKey: string;
  calendar: SpendingCalendarResult;
  mom: MoMInsightsResult;
  tagSummary: TagSummaryItem[];
  topExpenses: Array<{
    id: string;
    description: string;
    amount: number;
    date: string;
    categoryName: string;
    tags: string | null;
  }>;
}

export default function MonthlyReportPage() {
  const [monthKey, setMonthKey] = useState(() => getMonthKey());
  const [dash, setDash] = useState<DashboardResponse | null>(null);
  const [insights, setInsights] = useState<InsightsReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const m = new URLSearchParams(window.location.search).get("month");
      if (m && /^\d{4}-\d{2}$/.test(m)) setMonthKey(m);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [dRes, iRes] = await Promise.all([
          fetch(`/api/dashboard?month=${encodeURIComponent(monthKey)}`, {
            cache: "no-store",
          }),
          fetch(`/api/insights?month=${encodeURIComponent(monthKey)}`, {
            cache: "no-store",
          }),
        ]);
        if (dRes.ok && !cancelled) setDash(await dRes.json());
        if (iRes.ok && !cancelled) setInsights(await iRes.json());
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [monthKey]);

  if (loading || !dash || !insights) {
    return (
      <div className="surface-card rounded-3xl p-8 text-center text-sm text-[var(--text-muted)]">
        Đang tổng hợp báo cáo tài chính tháng {monthKey}...
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Action Toolbar (Hidden when printing to PDF) */}
      <div className="flex items-center justify-between gap-2 flex-wrap print:hidden">
        <Link
          href="/"
          className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] text-xs sm:text-sm font-semibold"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại</span>
        </Link>

        <div className="flex items-center gap-2">
          <input
            type="month"
            aria-label="Chọn tháng báo cáo"
            value={monthKey}
            onChange={(e) => e.target.value && setMonthKey(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-1.5 text-sm font-semibold"
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-md shadow-teal-600/25 text-xs sm:text-sm font-semibold active:scale-95 transition-all"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>In / Lưu PDF</span>
          </button>
        </div>
      </div>

      {/* Printable A4 Sheet */}
      <article className="surface-card rounded-3xl p-5 sm:p-8 space-y-6 print:shadow-none print:border-0 print:p-0 print:bg-white print:text-slate-900">
        <header className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-teal-500 to-sky-600 text-white flex items-center justify-center shrink-0">
              <WalletCards className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                Báo Cáo Tài Chính Tháng {monthKey}
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                FinWise AI · Tài khoản: <strong>{dash.profile.name}</strong> · Phương pháp:{" "}
                <strong>{dash.activeMethod.name}</strong>
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-[var(--text-muted)]">
            <p className="font-bold text-teal-700 dark:text-teal-300 text-base tabular-nums">
              {dash.healthScore.totalScore}/100đ ({dash.healthScore.grade})
            </p>
            <p>Xuất ngày {new Date().toLocaleDateString("vi-VN")}</p>
          </div>
        </header>

        {/* Executive KPI Grid */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[var(--border-subtle)] p-3.5">
            <p className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Tổng Thu</p>
            <p className="text-lg font-extrabold tabular-nums text-emerald-600 mt-1">
              {formatVND(dash.kpis.totalIncome)}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] p-3.5">
            <p className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Tổng Chi</p>
            <p className="text-lg font-extrabold tabular-nums text-rose-600 mt-1">
              {formatVND(dash.kpis.totalExpense)}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] p-3.5">
            <p className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Tiết Kiệm Ròng</p>
            <p className="text-lg font-extrabold tabular-nums mt-1">
              {formatVND(dash.kpis.netSavings)}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] p-3.5">
            <p className="text-[11px] font-bold uppercase text-[var(--text-muted)]">Tỷ Lệ Tiết Kiệm</p>
            <p className="text-lg font-extrabold tabular-nums text-teal-700 dark:text-teal-300 mt-1">
              {dash.kpis.actualSavingsRate}% / {dash.kpis.targetSavingsPercent}%
            </p>
          </div>
        </section>

        {/* Wallets & Buckets */}
        {dash.wallets && dash.wallets.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
              1. Số Dư Các Ví Thanh Toán
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {dash.wallets.map((w) => (
                <div key={w.id} className="rounded-xl border border-[var(--border-subtle)] p-3">
                  <p className="text-xs font-semibold text-[var(--text-muted)]">{w.name}</p>
                  <p className="text-sm font-extrabold tabular-nums mt-0.5">
                    {formatVND(w.currentBalance)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-2.5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
            2. Thực Hiện Các Hũ Tài Chính ({dash.activeMethod.name})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th className="py-2 pr-3">Tên hũ</th>
                  <th className="py-2 px-3 text-right">Tỷ trọng</th>
                  <th className="py-2 px-3 text-right">Hạn mức</th>
                  <th className="py-2 px-3 text-right">Đã chi</th>
                  <th className="py-2 pl-3 text-right">Còn lại</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                {dash.activeMethod.buckets.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 pr-3 font-semibold">{b.name}</td>
                    <td className="py-2 px-3 text-right">{b.percentage}%</td>
                    <td className="py-2 px-3 text-right">{formatVND(b.allocatedAmount)}</td>
                    <td className="py-2 px-3 text-right">{formatVND(b.spentAmount)}</td>
                    <td className="py-2 pl-3 text-right font-bold">
                      {formatVND(b.allocatedAmount - b.spentAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* MoM Comparison */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
            3. So Sánh Với Tháng Trước ({insights.mom.prevMonthKey})
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th className="py-2 pr-3">Danh mục</th>
                  <th className="py-2 px-3 text-right">Tháng {monthKey}</th>
                  <th className="py-2 px-3 text-right">Tháng {insights.mom.prevMonthKey}</th>
                  <th className="py-2 pl-3 text-right">Biến động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                {insights.mom.categories.map((c) => (
                  <tr key={c.name}>
                    <td className="py-2 pr-3 font-semibold">{c.name}</td>
                    <td className="py-2 px-3 text-right">{formatVND(c.current)}</td>
                    <td className="py-2 px-3 text-right">{formatVND(c.previous)}</td>
                    <td
                      className={`py-2 pl-3 text-right font-bold ${
                        c.delta > 0 ? "text-rose-600" : "text-emerald-600"
                      }`}
                    >
                      {c.delta > 0 ? "+" : ""}
                      {formatVND(c.delta)}
                      {c.pctChange !== null ? ` (${c.pctChange > 0 ? "+" : ""}${c.pctChange}%)` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Top Expenses */}
        {insights.topExpenses.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
              4. Các Khoản Chi Lớn Nhất Tháng ({insights.calendar.noSpendDays} ngày 0 chi · Streak tốt nhất {insights.calendar.bestNoSpendStreak} ngày)
            </h2>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {insights.topExpenses.map((e) => (
                <div key={e.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-semibold">{e.description}</span>
                    <span className="text-[var(--text-muted)] ml-2">
                      ({e.categoryName} · {new Date(e.date).toLocaleDateString("vi-VN")})
                    </span>
                  </div>
                  <strong className="tabular-nums shrink-0">{formatVND(e.amount)}</strong>
                </div>
              ))}
            </div>
          </section>
        )}
      </article>
    </div>
  );
}
