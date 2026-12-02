"use client";

import React from "react";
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
  const totalCategoryExpense = categoryBreakdown.reduce(
    (s, c) => s + c.total,
    0
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Cashflow Comparison Bar Chart */}
      <div className="lg:col-span-7 surface-card rounded-[20px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-base font-bold tracking-tight">
              Dòng tiền Thu – Chi – Tiết kiệm
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              So sánh hiệu suất 4 tháng gần nhất (đơn vị: VNĐ)
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-medium text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Thu nhập
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
              Chi tiêu
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Tiết kiệm
            </span>
          </div>
        </div>

        <div className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={monthlyTrend}
              margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
              barGap={4}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--border-subtle)"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: "var(--text-muted)", fontSize: 12, fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => formatCompactVND(Number(v))}
                tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "var(--bg-subtle)", opacity: 0.45 }}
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
                  borderRadius: "0.85rem",
                  boxShadow: "var(--shadow-float)",
                  fontSize: "12px",
                  color: "var(--text-primary)",
                }}
              />
              <Bar
                dataKey="income"
                fill="#10B981"
                radius={[6, 6, 0, 0]}
                maxBarSize={24}
              />
              <Bar
                dataKey="expense"
                fill="#2563EB"
                radius={[6, 6, 0, 0]}
                maxBarSize={24}
              />
              <Bar
                dataKey="savings"
                fill="#F59E0B"
                radius={[6, 6, 0, 0]}
                maxBarSize={24}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Breakdown Donut */}
      <div className="lg:col-span-5 surface-card rounded-[20px] p-5 flex flex-col">
        <div className="mb-4">
          <h2 className="text-base font-bold tracking-tight">
            Cơ cấu chi tiêu theo danh mục
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Tỷ trọng các nhóm chi thực tế tháng hiện tại
          </p>
        </div>

        {categoryBreakdown.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-xs text-[var(--text-muted)] py-12">
            Chưa có giao dịch chi tiêu trong tháng này.
          </div>
        ) : (
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 items-center gap-4">
            <div className="sm:col-span-5 h-52 w-full min-w-0 relative">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    dataKey="total"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={74}
                    paddingAngle={2.5}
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
                      borderRadius: "0.85rem",
                      boxShadow: "var(--shadow-float)",
                      fontSize: "12px",
                      color: "var(--text-primary)",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Tổng chi
                </span>
                <span className="text-sm font-bold tabular-nums mt-0.5">
                  {formatCompactVND(totalCategoryExpense)}
                </span>
              </div>
            </div>

            <ul className="sm:col-span-7 space-y-2.5 max-h-52 overflow-y-auto pr-1">
              {categoryBreakdown.map((cat) => {
                const pct =
                  totalCategoryExpense > 0
                    ? Math.round((cat.total / totalCategoryExpense) * 100)
                    : 0;
                return (
                  <li
                    key={cat.name}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {cat.name}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums shrink-0 text-[var(--text-secondary)]">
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
