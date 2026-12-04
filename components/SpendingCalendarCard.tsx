// c:/Users/PC/AppForSelf/FinWise-AI/components/SpendingCalendarCard.tsx
// TypeScript / React Client Component / Next.js / FinWise AI

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Flame,
  TrendingUp,
  TrendingDown,
  Hash,
  FileText,
  ChevronRight,
} from "lucide-react";
import { formatCompactVND, formatVND } from "@/lib/format";
import type {
  CalendarDayCell,
  MoMInsightsResult,
  SpendingCalendarResult,
  TagSummaryItem,
} from "@/lib/insights-engine";

interface InsightsPayload {
  monthKey: string;
  calendar: SpendingCalendarResult;
  mom: MoMInsightsResult;
  tagSummary: TagSummaryItem[];
}

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

const HEAT_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "bg-[var(--bg-subtle)]/80 text-[var(--text-secondary)]",
  1: "bg-teal-500/18 text-teal-900 dark:text-teal-200 border border-teal-500/25",
  2: "bg-sky-500/28 text-sky-950 dark:text-sky-100 border border-sky-500/35",
  3: "bg-amber-500/32 text-amber-950 dark:text-amber-100 border border-amber-500/40",
  4: "bg-rose-500/35 text-rose-950 dark:text-rose-100 border border-rose-500/45 font-extrabold",
};

export function SpendingCalendarCard({
  monthKey,
  hideBalances = false,
}: {
  monthKey: string;
  hideBalances?: boolean;
}) {
  const [data, setData] = useState<InsightsPayload | null>(null);
  const [selectedDay, setSelectedDay] = useState<CalendarDayCell | null>(null);
  const [subTab, setSubTab] = useState<"calendar" | "mom">("calendar");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await fetch(
        `/api/insights?month=${encodeURIComponent(monthKey)}`,
        { cache: "no-store" }
      );
      if (res.ok && !cancelled) {
        const json: InsightsPayload = await res.json();
        setData(json);
        const todayCell = json.calendar.days.find((d) => d.isToday) ?? null;
        setSelectedDay(todayCell);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [monthKey]);

  if (!data) return null;

  const money = (amount: number, compact = false) =>
    hideBalances ? "••••••" : compact ? formatCompactVND(amount) : formatVND(amount);

  const { calendar, mom, tagSummary } = data;

  return (
    <section
      aria-label="Lịch chi tiêu và so sánh tháng trước"
      className="surface-card rounded-3xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-9 w-9 rounded-2xl bg-teal-500/12 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <CalendarDays className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold tracking-tight">
              Lịch Chi Tiêu &amp; So Sánh Tháng
            </h2>
            <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">
              Heatmap từng ngày · Chuỗi không tiêu vặt · Báo cáo PDF
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex p-0.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setSubTab("calendar")}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                subTab === "calendar"
                  ? "bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-xs"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Lịch nhiệt
            </button>
            <button
              type="button"
              onClick={() => setSubTab("mom")}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                subTab === "mom"
                  ? "bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-xs"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              So tháng trước
            </button>
          </div>

          <Link
            href={`/report?month=${encodeURIComponent(monthKey)}`}
            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs font-semibold text-teal-700 dark:text-teal-300 shrink-0 active:scale-95 transition-all"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>PDF</span>
          </Link>
        </div>
      </div>

      {subTab === "calendar" ? (
        <div className="space-y-3.5">
          {/* No-Spend Streak + Daily Avg Pills */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-[var(--bg-subtle)]/75 px-3 py-2 space-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                <Flame className="h-3 w-3 text-amber-500 shrink-0" aria-hidden="true" />
                Streak 0₫
              </span>
              <p className="text-sm font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                {calendar.bestNoSpendStreak} ngày
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--bg-subtle)]/75 px-3 py-2 space-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Ngày 0 chi
              </span>
              <p className="text-sm font-extrabold tabular-nums">
                {calendar.noSpendDays} ngày
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--bg-subtle)]/75 px-3 py-2 space-y-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                TB/Ngày
              </span>
              <p className="text-sm font-extrabold tabular-nums truncate">
                {money(calendar.avgDailyExpense, true)}
              </p>
            </div>
          </div>

          {/* 7-Column Heatmap Grid */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((w) => (
                <span
                  key={w}
                  className="text-[10px] font-bold text-[var(--text-muted)] py-0.5"
                >
                  {w}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: calendar.leadingEmptyDays }).map((_, i) => (
                <div key={`e-${i}`} className="aspect-square" />
              ))}
              {calendar.days.map((cell) => {
                const isSelected = selectedDay?.dateKey === cell.dateKey;
                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDay(cell)}
                    className={`aspect-square rounded-xl flex flex-col items-center justify-center p-0.5 text-xs tabular-nums transition-all active:scale-95 ${
                      cell.isFuture
                        ? "opacity-40 bg-[var(--bg-subtle)]/40 text-[var(--text-muted)]"
                        : HEAT_CLASSES[cell.intensity]
                    } ${
                      isSelected
                        ? "ring-2 ring-teal-600 dark:ring-teal-400 ring-offset-1 ring-offset-[var(--bg-surface-solid)]"
                        : cell.isToday
                          ? "ring-1 ring-sky-500"
                          : ""
                    }`}
                  >
                    <span className="leading-none font-bold">{cell.day}</span>
                    {cell.expense > 0 && !hideBalances && (
                      <span className="text-[8.5px] leading-none mt-0.5 opacity-85 truncate max-w-full">
                        {formatCompactVND(cell.expense)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Detail Bar */}
          {selectedDay && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold">
                  Ngày {selectedDay.dateKey.split("-").reverse().join("/")}
                  {selectedDay.isToday ? " (Hôm nay)" : ""}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {selectedDay.count === 0
                    ? "Không phát sinh giao dịch nào"
                    : `${selectedDay.count} GD · Chi ${money(selectedDay.expense)} ${
                        selectedDay.income > 0 ? `· Thu +${money(selectedDay.income)}` : ""
                      }`}
                </p>
              </div>
              {selectedDay.count > 0 && (
                <Link
                  href={`/transactions?range=custom&from=${selectedDay.dateKey}&to=${selectedDay.dateKey}`}
                  className="shrink-0 min-h-[34px] inline-flex items-center gap-0.5 px-2.5 py-1 rounded-xl bg-teal-500/12 text-teal-700 dark:text-teal-300 text-[11px] font-bold"
                >
                  Xem
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* MoM Totals Strip */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3 space-y-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Chi tiêu so với {mom.prevMonthKey}
              </span>
              <p className="text-base font-extrabold tabular-nums">
                {money(mom.currentExpense, true)}
              </p>
              <p
                className={`text-[11px] font-bold inline-flex items-center gap-1 ${
                  (mom.expenseDeltaPct ?? 0) > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {(mom.expenseDeltaPct ?? 0) > 0 ? (
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {mom.expenseDeltaPct === null
                  ? "Chưa có dữ liệu tháng trước"
                  : `${mom.expenseDeltaPct > 0 ? "+" : ""}${mom.expenseDeltaPct}% (${money(mom.prevExpense, true)})`}
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3 space-y-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Thu nhập so với {mom.prevMonthKey}
              </span>
              <p className="text-base font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                {money(mom.currentIncome, true)}
              </p>
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                {mom.incomeDeltaPct === null
                  ? "Chưa có dữ liệu tháng trước"
                  : `${mom.incomeDeltaPct > 0 ? "+" : ""}${mom.incomeDeltaPct}% (${money(mom.prevIncome, true)})`}
              </p>
            </div>
          </div>

          {/* Category MoM Breakdown */}
          {mom.categories.length > 0 && (
            <div className="space-y-2">
              {mom.categories.slice(0, 5).map((cat) => (
                <div
                  key={cat.name}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="font-semibold truncate">{cat.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="font-bold">{money(cat.current, true)}</span>
                    {cat.pctChange !== null && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          cat.delta > 0
                            ? "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                            : cat.delta < 0
                              ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                              : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                        }`}
                      >
                        {cat.pctChange > 0 ? "+" : ""}
                        {cat.pctChange}%
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Event #Tags Summary Strip (if any tags used this month) */}
      {tagSummary.length > 0 && (
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
            <Hash className="h-3 w-3 text-teal-600" aria-hidden="true" />
            Chi tiêu theo thẻ sự kiện tháng này
          </p>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap">
            {tagSummary.map((t) => (
              <Link
                key={t.tag}
                href={`/transactions?tag=${encodeURIComponent(t.tag)}`}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-teal-500/25 bg-teal-500/10 text-teal-800 dark:text-teal-200 text-xs font-semibold active:scale-95 transition-all"
              >
                <span>#{t.tag}</span>
                <span className="text-[11px] font-bold tabular-nums opacity-85">
                  {money(t.expense, true)}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
