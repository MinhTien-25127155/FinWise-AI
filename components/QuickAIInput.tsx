"use client";

import React, { useEffect, useRef, useState } from "react";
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
  Mic,
  MicOff,
} from "lucide-react";

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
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
  "Ăn bún bò 50k, đổ xăng 120k, freelance 3.5tr",
  "Cơm tấm 45k, mua tai nghe 1.2tr",
  "Ăn phở 55k, trà sữa 45k, thưởng 2tr",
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
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceTranscriptRef = useRef("");

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore cleanup errors
      }
    };
  }, []);

  const toggleVoiceInput = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        setListening(false);
      }
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError(
        "Trình duyệt này chưa hỗ trợ ghi âm giọng nói. Hãy dùng Chrome/Edge/Safari mới nhất."
      );
      return;
    }

    setError(null);
    voiceTranscriptRef.current = "";
    const rec = new SpeechRec();
    rec.lang = "vi-VN";
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.continuous = false;

    rec.onresult = (event) => {
      let combined = "";
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0]?.transcript ?? "";
      }
      const cleaned = combined.trim();
      voiceTranscriptRef.current = cleaned;
      if (cleaned) setText(cleaned);
    };

    rec.onerror = (ev) => {
      setListening(false);
      if (ev.error === "not-allowed") {
        setError("Bạn cần cấp quyền Micro để nhập thu chi bằng giọng nói.");
      } else if (ev.error !== "no-speech" && ev.error !== "aborted") {
        setError("Không nhận diện được giọng nói. Vui lòng thử nói lại rõ hơn.");
      }
    };

    rec.onend = () => {
      setListening(false);
      const finalTranscript = voiceTranscriptRef.current.trim();
      if (finalTranscript) {
        void handleParse(finalTranscript);
      }
    };

    recognitionRef.current = rec;
    try {
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setError("Không thể khởi động Micro lúc này.");
    }
  };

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
      className="ai-spotlight-shell rounded-3xl p-4 sm:p-5 space-y-3.5 overflow-hidden"
    >
      {/* Subtle luminous gradient accent bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-teal-500 via-sky-500 to-emerald-400 opacity-90"
      />

      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-9 w-9 rounded-2xl bg-gradient-to-br from-teal-500 to-sky-600 text-white shadow-sm shadow-teal-600/25 flex items-center justify-center shrink-0">
            <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold tracking-tight truncate">
              AI Ghi Chép Siêu Tốc
            </h2>
            <p className="text-[11px] sm:text-xs text-[var(--text-muted)] truncate">
              Tự tách nhiều khoản &amp; phân bổ theo{" "}
              <strong className="text-[var(--text-secondary)]">
                {activeMethodName}
              </strong>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenReceipt}
          aria-label="Quét ảnh hóa đơn bằng OCR"
          className="h-10 sm:h-9 inline-flex items-center gap-1.5 px-3 sm:px-3.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs font-semibold shrink-0 active:scale-95 transition-all"
        >
          <Camera
            className="h-4 w-4 text-teal-600 dark:text-teal-400"
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Quét hóa đơn</span>
          <span className="sm:hidden">Quét HĐ</span>
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleParse();
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <label htmlFor="quick-ai-input" className="sr-only">
          Nhập câu thu chi tiếng Việt tự nhiên
        </label>
        <div className="flex items-center gap-2 flex-1 min-w-0">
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
            placeholder={
              listening
                ? "Đang nghe tiếng Việt... (VD: ăn phở 55k, đổ xăng 100k)"
                : 'VD: "Ăn bún bò 50k, đổ xăng 120k, lương 15tr"'
            }
            className="flex-1 min-w-0 min-h-[48px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-4 py-2.5 text-base sm:text-sm placeholder:text-[var(--text-muted)] focus:border-teal-600 transition-colors duration-200"
          />
          <button
            type="button"
            onClick={toggleVoiceInput}
            aria-label={listening ? "Dừng ghi âm giọng nói" : "Nhập bằng giọng nói tiếng Việt"}
            aria-pressed={listening}
            title="Nói tiếng Việt để ghi thu chi"
            className={`h-12 w-12 inline-flex items-center justify-center rounded-2xl border shrink-0 active:scale-95 transition-all ${
              listening
                ? "border-rose-500 bg-rose-600 text-white shadow-md shadow-rose-600/35 animate-pulse"
                : "border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-teal-700 dark:text-teal-300"
            }`}
          >
            {listening ? (
              <MicOff className="h-4.5 w-4.5" aria-hidden="true" />
            ) : (
              <Mic className="h-4.5 w-4.5" aria-hidden="true" />
            )}
          </button>
        </div>
        <button
          type="submit"
          disabled={parsing || !text.trim()}
          className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-sm font-semibold active:scale-[0.98] transition-all disabled:opacity-45 shrink-0"
        >
          {parsing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Wand2 className="h-4 w-4" aria-hidden="true" />
          )}
          {parsing ? "Đang tách..." : "Phân tích"}
        </button>
      </form>

      {drafts.length === 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1 sm:flex-wrap sm:overflow-visible">
          <span className="text-[11px] text-[var(--text-muted)] font-semibold shrink-0">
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
              className="shrink-0 sm:shrink px-3.5 py-1.5 min-h-[34px] rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/85 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] text-xs font-medium text-left active:scale-95 transition-all"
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
        <div className="rounded-2xl border border-blue-500/25 bg-blue-500/[0.05] p-3.5 sm:p-4 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-blue-700 dark:text-blue-300">
                Đã tách {drafts.length} giao dịch nháp
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--bg-surface-solid)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <Cpu className="h-3 w-3" aria-hidden="true" />
                {mode === "GEMINI" ? "Gemini 2.5 Flash" : "Local Smart Parser"}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrafts([])}
                className="min-h-[40px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl border border-[var(--border-strong)] sm:border-transparent text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] transition-colors"
              >
                Hủy nháp
              </button>
              <button
                type="button"
                onClick={handleConfirmAll}
                disabled={saving}
                className="min-h-[40px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-xl btn-lux-emerald text-xs font-semibold active:scale-95 transition-all disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "Đang lưu..." : "Lưu tất cả"}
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
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5 space-y-2.5 shadow-sm"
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
                      className="h-9 w-9 inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <input
                    type="text"
                    aria-label="Mô tả giao dịch nháp"
                    value={item.description}
                    onChange={(e) =>
                      updateDraft(idx, { description: e.target.value })
                    }
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm sm:text-xs font-semibold"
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
                      className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs font-medium"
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
                        className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs font-medium"
                      >
                        {buckets.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="inline-flex items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 px-2 py-1.5 text-xs font-semibold">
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
