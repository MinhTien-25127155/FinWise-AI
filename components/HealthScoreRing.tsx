"use client";

import React, { useId } from "react";

interface HealthScoreRingProps {
  score: number;
  grade: string;
  size?: number;
}

export function HealthScoreRing({
  score,
  grade,
  size = 116,
}: HealthScoreRingProps) {
  const gradId = useId();
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const [gradStart, gradEnd, glowColor] =
    clamped >= 80
      ? ["#34D399", "#059669", "rgba(16, 185, 129, 0.35)"]
      : clamped >= 65
        ? ["#38BDF8", "#2563EB", "rgba(37, 99, 235, 0.35)"]
        : clamped >= 45
          ? ["#FBBF24", "#D97706", "rgba(245, 158, 11, 0.35)"]
          : ["#FB7185", "#E11D48", "rgba(244, 63, 94, 0.38)"];

  const gradeBadge =
    clamped >= 80
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
      : clamped >= 65
        ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/25"
        : clamped >= 45
          ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/25"
          : "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/25";

  return (
    <div className="flex items-center gap-4">
      <div
        className="relative inline-flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
        role="img"
        aria-label={`Điểm sức khỏe tài chính ${clamped} trên 100 — ${grade}`}
      >
        <svg
          width={size}
          height={size}
          className="-rotate-90 overflow-visible"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={gradStart} />
              <stop offset="100%" stopColor={gradEnd} />
            </linearGradient>
          </defs>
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
            stroke={`url(#${gradId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-700"
            style={{ filter: `drop-shadow(0 0 6px ${glowColor})` }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-extrabold tabular-nums leading-none tracking-tight">
            {clamped}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mt-1">
            / 100
          </span>
        </div>
      </div>

      <div className="space-y-1.5 min-w-0">
        <span
          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${gradeBadge}`}
        >
          {grade}
        </span>
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          Chấm điểm tự động theo 4 trụ cột: tiết kiệm, kỷ luật hũ, tốc độ chi và dòng tiền.
        </p>
      </div>
    </div>
  );
}
