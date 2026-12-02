"use client";

import React from "react";

interface HealthScoreRingProps {
  score: number;
  grade: string;
  size?: number;
}

export function HealthScoreRing({
  score,
  grade,
  size = 112,
}: HealthScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 80
      ? "#10B981"
      : clamped >= 65
        ? "#2563EB"
        : clamped >= 45
          ? "#F59E0B"
          : "#F43F5E";

  const gradeBadge =
    clamped >= 80
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
      : clamped >= 65
        ? "bg-blue-500/15 text-blue-700 dark:text-blue-300"
        : clamped >= 45
          ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
          : "bg-rose-500/15 text-rose-700 dark:text-rose-300";

  return (
    <div className="flex items-center gap-4">
      <div
        className="relative inline-flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
        role="img"
        aria-label={`Điểm sức khỏe tài chính ${clamped} trên 100 — ${grade}`}
      >
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--bg-subtle)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold tabular-nums leading-none">
            {clamped}
          </span>
          <span className="text-[11px] font-medium text-[var(--text-muted)] mt-0.5">
            / 100
          </span>
        </div>
      </div>

      <div className="space-y-1.5 min-w-0">
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${gradeBadge}`}
        >
          {grade}
        </span>
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          Đánh giá tự động theo 4 trụ cột: tiết kiệm, kỷ luật hũ, tốc độ chi và dòng tiền.
        </p>
      </div>
    </div>
  );
}
