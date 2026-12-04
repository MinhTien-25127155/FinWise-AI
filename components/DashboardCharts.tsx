"use client";

import React, { useId } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { formatCompactVND, formatVND } from "@/lib/format";

interface DashboardChartsProps {
  monthlyTrend: Array<{
    month: string;
    label: string;
    income: number;
    expense: number;
    savings: number;
  }>;
  categoryBreakdown: Array<{
    name: string;
    color: string;
    total: number;
  }>;
}

export function DashboardCharts({
  monthlyTrend,
  categoryBreakdown,
}: DashboardChartsProps) {
  const idPrefix = useId().replace(/:/g, "");
  const totalCategoryExpense = categoryBreakdown.reduce(
    (s, c) => s + c.total,
    0
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
      {/* Cashflow Comparison Bar Chart */}
      <div className="lg:col-span-7 surface-card rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 sm:mb-5">
          <div>
            <h2 className="text-sm sm:text-base font-bold tracking-tight">
              Dòng tiền Thu – Chi – Tiết kiệm
            </h2>
            <p className="text-[11px] sm:text-xs text-[var(--text-muted)] mt-0.5">
              Hiệu suất 4 tháng gần nhất (VNĐ)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] sm:text-xs font-semibold text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-teal-600 to-emerald-400" />
              Thu
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-sky-600 to-cyan-400" />
              Chi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-400" />
              Tiết kiệm
            </span>
          </div>
        </div>

        <div className="h-52 sm:h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={monthlyTrend}
              margin={{ top: 8, right: 6, left: -14, bottom: 0 }}
              barGap={4}
            >
              <defs>
                <linearGradient id={`${idPrefix}-inc`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2DD4BF" stopOpacity={1} />
                  <stop offset="100%" stopColor="#0D9488" stopOpacity={0.88} />
                </linearGradient>
                <linearGradient id={`${idPrefix}-exp`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity={1} />
                  <stop offset="100%" stopColor="#0284C7" stopOpacity={0.88} />
                </linearGradient>
                <linearGradient id={`${idPrefix}-sav`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FBBF24" stopOpacity={1} />
                  <stop offset="100%" stopColor="#D97706" stopOpacity={0.85} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--border-subtle)"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: "var(--text-muted)", fontSize: 11, fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => formatCompactVND(Number(v))}
                tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={48}
              />
              <Tooltip
                cursor={{ fill: "var(--bg-subtle)", opacity: 0.5, radius: 8 }}
                formatter={(value, name) => {
                  const labels: Record<string, string> = {
                    income: "Thu nhập",
                    expense: "Chi tiêu",
                    savings: "Tiết kiệm ròng",
                  };
                  return [
                    formatVND(Number(value ?? 0)),
                    labels[String(name)] ?? String(name),
                  ];
                }}
                contentStyle={{
                  backgroundColor: "var(--bg-surface-solid)",
                  borderColor: "var(--border-strong)",
                  borderRadius: "1rem",
                  boxShadow: "var(--shadow-float)",
                  fontSize: "12px",
                  color: "var(--text-primary)",
                }}
              />
              <Bar
                dataKey="income"
                fill={`url(#${idPrefix}-inc)`}
                radius={[8, 8, 2, 2]}
                maxBarSize={22}
              />
              <Bar
                dataKey="expense"
                fill={`url(#${idPrefix}-exp)`}
                radius={[8, 8, 2, 2]}
                maxBarSize={22}
              />
              <Bar
                dataKey="savings"
                fill={`url(#${idPrefix}-sav)`}
                radius={[8, 8, 2, 2]}
                maxBarSize={22}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Breakdown Donut */}
      <div className="lg:col-span-5 surface-card rounded-3xl p-4 sm:p-5 flex flex-col">
        <div className="mb-3 sm:mb-4">
          <h2 className="text-sm sm:text-base font-bold tracking-tight">
            Cơ cấu chi tiêu theo danh mục
          </h2>
          <p className="text-[11px] sm:text-xs text-[var(--text-muted)] mt-0.5">
            Tỷ trọng các nhóm chi thực tế tháng hiện tại
          </p>
        </div>

        {categoryBreakdown.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-xs text-[var(--text-muted)] py-10">
            Chưa có giao dịch chi tiêu trong tháng này.
          </div>
        ) : (
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 items-center gap-4">
            <div className="sm:col-span-5 h-44 sm:h-52 w-full min-w-0 relative">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    dataKey="total"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={46}
                    outerRadius={70}
                    paddingAngle={3}
                    cornerRadius={5}
                  >
                    {categoryBreakdown.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => formatVND(Number(val ?? 0))}
                    contentStyle={{
                      backgroundColor: "var(--bg-surface-solid)",
                      borderColor: "var(--border-strong)",
                      borderRadius: "1rem",
                      boxShadow: "var(--shadow-float)",
                      fontSize: "12px",
                      color: "var(--text-primary)",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
                  Tổng chi
                </span>
                <span className="text-sm font-extrabold tabular-nums mt-0.5">
                  {formatCompactVND(totalCategoryExpense)}
                </span>
              </div>
            </div>

            <ul className="sm:col-span-7 space-y-2 max-h-48 sm:max-h-52 overflow-y-auto pr-1">
              {categoryBreakdown.map((cat) => {
                const pct =
                  totalCategoryExpense > 0
                    ? Math.round((cat.total / totalCategoryExpense) * 100)
                    : 0;
                return (
                  <li
                    key={cat.name}
                    className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-xl hover:bg-[var(--bg-subtle)]/60 transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0 ring-2 ring-white/20"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate font-semibold text-[var(--text-primary)]">
                        {cat.name}
                      </span>
                    </span>
                    <span className="font-bold tabular-nums shrink-0 text-[var(--text-secondary)]">
                      {pct}% · {formatCompactVND(cat.total)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
