"use client";

import React, { useState } from "react";
import {
  Sparkles,
  Camera,
  Check,
  Trash2,
  Loader2,
  ArrowDownLeft,
  ArrowUpRight,
  Wand2,
  Cpu,
} from "lucide-react";
import { formatVND } from "@/lib/format";
import type { BucketDTO, CategoryDTO } from "@/types/finance";

interface ParsedDraft {
  amount: number;
  type: "INCOME" | "EXPENSE";
  description: string;
  categoryId: string | null;
  categoryName: string;
  bucketId: string | null;
  bucketName: string | null;
  paymentMethod: "CASH" | "BANK_TRANSFER" | "E_WALLET" | "CREDIT_CARD";
  date: string;
}

interface QuickAIInputProps {
  categories: CategoryDTO[];
  buckets: BucketDTO[];
  activeMethodName: string;
  onOpenReceipt: () => void;
  onSaved: (
    alerts?: Array<{ severity: string; title: string; message: string }>
  ) => void;
}

const EXAMPLE_PROMPTS = [
  "Sáng ăn bún bò 50k, đổ xăng 120k, chiều nhận tiền freelance 3.5tr",
  "Trưa ăn cơm tấm 45k, mua tai nghe 1.2tr",
  "Ăn phở 55k, trà sữa 45k, thưởng dự án 2tr",
];

export function QuickAIInput({
  categories,
  buckets,
  activeMethodName,
  onOpenReceipt,
  onSaved,
}: QuickAIInputProps) {
  const [text, setText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<"GEMINI" | "LOCAL_FALLBACK" | null>(null);
  const [drafts, setDrafts] = useState<ParsedDraft[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleParse = async (overrideText?: string) => {
    const query = (overrideText ?? text).trim();
    if (!query) return;
    setError(null);
    setParsing(true);
    try {
      const res = await fetch("/api/ai/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: query }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể phân tích câu nhập liệu.");
        return;
      }
      if (!data.items || data.items.length === 0) {
        setError(
          "Chưa nhận diện được số tiền hợp lệ. Hãy thử ví dụ: 'Ăn phở 55k, đổ xăng 100k'."
        );
        return;
      }
      setDrafts(data.items);
      setMode(data.mode);
    } catch {
      setError("Lỗi kết nối khi phân tích giao dịch.");
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmAll = async () => {
    if (drafts.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: drafts.map((d) => ({
            ...d,
            autoAllocate: d.type === "INCOME",
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể lưu các giao dịch.");
        return;
      }
      setDrafts([]);
      setText("");
      onSaved(data.alerts);
    } catch {
      setError("Lỗi kết nối khi lưu giao dịch.");
    } finally {
      setSaving(false);
    }
  };

  const updateDraft = (idx: number, patch: Partial<ParsedDraft>) => {
    setDrafts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  return (
    <section
      aria-label="Nhập liệu thu chi nhanh bằng AI"
      className="surface-card rounded-[20px] p-5 space-y-3.5 relative overflow-hidden"
    >
      {/* Subtle top luminous accent hairline */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-blue-600 via-sky-500 to-emerald-500 opacity-85"
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3">
          <span className="h-9 w-9 rounded-xl bg-blue-600/12 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0">
            <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold tracking-tight">
              Ghi chép siêu tốc bằng AI Tiếng Việt
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Nhập nhiều khoản trong 1 câu — tự tách thẻ, gán hũ &amp; phân bổ theo{" "}
              <strong className="text-[var(--text-secondary)]">
                {activeMethodName}
              </strong>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenReceipt}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs font-semibold transition-colors duration-200"
        >
          <Camera
            className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400"
            aria-hidden="true"
          />
          Quét hóa đơn
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleParse();
        }}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <label htmlFor="quick-ai-input" className="sr-only">
          Nhập câu thu chi tiếng Việt tự nhiên
        </label>
        <input
          id="quick-ai-input"
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              handleParse();
            }
          }}
          placeholder='VD: "Sáng ăn bún bò 50k, đổ xăng 120k, chiều nhận tiền freelance 3.5tr"'
          className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-4 py-3 text-sm placeholder:text-[var(--text-muted)] focus:border-blue-600 transition-colors duration-200"
        />
        <button
          type="submit"
          disabled={parsing || !text.trim()}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors duration-200 disabled:opacity-50 shrink-0"
        >
          {parsing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Wand2 className="h-4 w-4" aria-hidden="true" />
          )}
          {parsing ? "Đang tách..." : "Phân tích ngay"}
        </button>
      </form>

      {drafts.length === 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[var(--text-muted)] font-semibold mr-1">
            Thử nhanh:
          </span>
          {EXAMPLE_PROMPTS.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setText(ex);
                handleParse(ex);
              }}
              className="px-3 py-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] text-left transition-colors duration-200 truncate max-w-full"
            >
              {ex}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      {/* Preview Cards */}
      {drafts.length > 0 && (
        <div className="rounded-2xl border border-blue-500/25 bg-blue-500/5 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-blue-700 dark:text-blue-300">
                Đã tách {drafts.length} giao dịch nháp
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--bg-surface-solid)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <Cpu className="h-3 w-3" aria-hidden="true" />
                {mode === "GEMINI" ? "Gemini 2.5 Flash" : "Local Smart Parser"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrafts([])}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] transition-colors"
              >
                Hủy nháp
              </button>
              <button
                type="button"
                onClick={handleConfirmAll}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "Đang lưu..." : "Xác nhận lưu tất cả"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {drafts.map((item, idx) => {
              const isInc = item.type === "INCOME";
              const matchingCats = categories.filter((c) => c.type === item.type);
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5 space-y-2.5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        isInc
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {isInc ? (
                        <ArrowDownLeft className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      )}
                      {isInc ? "Thu nhập" : "Chi tiêu"}
                    </span>

                    <span
                      className={`text-sm font-bold tabular-nums ${
                        isInc
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {isInc ? "+" : "-"}
                      {formatVND(item.amount)}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        setDrafts((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Xóa thẻ nháp ${item.description}`}
                      className="p-1 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <input
                    type="text"
                    aria-label="Mô tả giao dịch nháp"
                    value={item.description}
                    onChange={(e) =>
                      updateDraft(idx, { description: e.target.value })
                    }
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-semibold"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Danh mục"
                      value={item.categoryId ?? ""}
                      onChange={(e) => {
                        const cat = matchingCats.find(
                          (c) => c.id === e.target.value
                        );
                        updateDraft(idx, {
                          categoryId: cat?.id ?? null,
                          categoryName: cat?.name ?? item.categoryName,
                        });
                      }}
                      className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1.5 text-[11px] font-medium"
                    >
                      {matchingCats.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>

                    {!isInc ? (
                      <select
                        aria-label="Hũ tài chính"
                        value={item.bucketId ?? ""}
                        onChange={(e) => {
                          const b = buckets.find((x) => x.id === e.target.value);
                          updateDraft(idx, {
                            bucketId: b?.id ?? null,
                            bucketName: b?.name ?? null,
                          });
                        }}
                        className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1.5 text-[11px] font-medium"
                      >
                        {buckets.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="inline-flex items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 px-2 py-1 text-[11px] font-semibold">
                        Chia tự động
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
