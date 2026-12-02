"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bot,
  Send,
  Sparkles,
  Loader2,
  Cpu,
  ShieldAlert,
  Lightbulb,
} from "lucide-react";
import { formatVND, getMonthKey } from "@/lib/format";
import { HealthScoreRing } from "@/components/HealthScoreRing";
import type { DashboardPayload } from "@/types/finance";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: "GEMINI" | "LOCAL_FALLBACK";
}

const QUICK_PROMPTS = [
  "Phân tích giúp tôi tháng này đang lãng phí tiền ở đâu nhất?",
  "Với thu nhập hiện tại, phương pháp chia tiền nào hợp với tôi nhất?",
  "Tôi muốn mua món đồ 10 triệu, cần để dành bao lâu để không ảnh hưởng quỹ tiết kiệm?",
  "Lập kế hoạch cắt giảm chi tiêu cho các ngày còn lại trong tháng.",
];

export default function AdvisorPage() {
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Xin chào! Tôi là FinWise AI Coach — Trợ lý tài chính cá nhân của bạn. Tôi đã đọc dữ liệu thu chi, các hũ ngân sách và cảnh báo tháng này. Bạn muốn tôi phân tích khía cạnh nào trước?",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const msgSeqRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await fetch(`/api/dashboard?month=${getMonthKey()}`, {
        cache: "no-store",
      });
      if (res.ok && !cancelled) {
        setDashboard(await res.json());
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const sendQuestion = async (text: string) => {
    const q = text.trim();
    if (!q || sending) return;

    msgSeqRef.current += 1;
    const userMsg: ChatMessage = {
      id: `u-${msgSeqRef.current}`,
      role: "user",
      content: q,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          monthKey: getMonthKey(),
        }),
      });
      const data = await res.json();
      msgSeqRef.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${msgSeqRef.current}`,
          role: "assistant",
          content: data.reply || "Xin lỗi, tôi chưa thể phân tích ngay lúc này.",
          mode: data.mode,
        },
      ]);
    } catch {
      msgSeqRef.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${msgSeqRef.current}`,
          role: "assistant",
          content: "Lỗi kết nối máy chủ khi hỏi Trợ lý AI.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight">
          Trợ Lý AI Cố Vấn Tài Chính (AI Coach)
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Chấm điểm Sức khỏe Tài chính (0–100) và tư vấn chiến lược chi tiêu dựa trên dữ liệu thực tế của bạn.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Financial Health Score & Real Context */}
        <aside className="lg:col-span-4 space-y-4">
          {dashboard && (
            <>
              <div className="surface-card rounded-[20px] p-5 space-y-4">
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
                  score={dashboard.healthScore.totalScore}
                  grade={dashboard.healthScore.grade}
                />

                <div className="space-y-2.5 pt-1">
                  {Object.values(dashboard.healthScore.pillars).map((p) => (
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
                          className="h-full rounded-full bg-blue-600 transition-all duration-300"
                          style={{ width: `${(p.score / p.max) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {dashboard.healthScore.optimizationSuggestion && (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs leading-relaxed flex items-start gap-2">
                    <Lightbulb
                      className="h-4 w-4 text-amber-500 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-bold text-amber-800 dark:text-amber-300 mb-0.5">
                        Đề xuất tối ưu phương pháp
                      </p>
                      <p className="text-[var(--text-secondary)]">
                        {dashboard.healthScore.optimizationSuggestion}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="surface-card rounded-[20px] p-4.5 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-bold">
                  <ShieldAlert
                    className="h-4 w-4 text-rose-500"
                    aria-hidden="true"
                  />
                  <span>Ngữ cảnh dữ liệu đang nạp cho AI</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Thu nhập tháng:</span>
                  <strong className="tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatVND(dashboard.kpis.totalIncome)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Chi tiêu tháng:</span>
                  <strong className="tabular-nums">
                    {formatVND(dashboard.kpis.totalExpense)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Tiết kiệm thực tế:</span>
                  <strong className="tabular-nums">
                    {dashboard.kpis.actualSavingsRate}% (Mục tiêu{" "}
                    {dashboard.kpis.targetSavingsPercent}%)
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Cảnh báo đang bật:</span>
                  <strong className="text-rose-600 dark:text-rose-400">
                    {dashboard.alerts.length} cảnh báo
                  </strong>
                </div>
              </div>
            </>
          )}
        </aside>

        {/* Right: Chat Panel */}
        <section
          aria-label="Khung chat cố vấn AI"
          className="lg:col-span-8 surface-card rounded-[20px] flex flex-col min-h-[560px] max-h-[76vh] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-blue-600/12 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Bot className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-bold">FinWise AI Financial Coach</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {dashboard?.profile.hasGeminiKey
                    ? "Đã kết nối Google Gemini 2.5 Flash"
                    : "Chế độ Cố vấn Định lượng Local (hoạt động không cần API Key)"}
                </p>
              </div>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-blue-600 text-white rounded-br-sm shadow-xs"
                      : "bg-[var(--bg-surface-solid)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-bl-sm shadow-xs"
                  }`}
                >
                  {m.content}
                  {m.mode && (
                    <div className="mt-2 pt-1.5 border-t border-[var(--border-subtle)] flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                      <Cpu className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {m.mode === "GEMINI"
                          ? "Phân tích bởi Gemini 2.5 Flash"
                          : "Phân tích bởi Công thức Định lượng FinWise"}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-[var(--bg-surface-solid)] border border-[var(--border-subtle)] px-4 py-3 text-xs flex items-center gap-2 text-[var(--text-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
                  <span>Đang phân tích dữ liệu tài chính của bạn...</span>
                </div>
              </div>
            )}
          </div>

          {/* Quick Prompts */}
          <div className="px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40">
            <div className="flex items-center gap-1.5 mb-2 text-[11px] font-semibold text-[var(--text-muted)]">
              <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Câu hỏi gợi ý nhanh:</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => sendQuestion(q)}
                  className="text-xs font-medium px-3 py-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-left transition-colors duration-200"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="p-4 border-t border-[var(--border-subtle)] flex gap-2.5"
          >
            <label htmlFor="ai-chat-input" className="sr-only">
              Đặt câu hỏi tài chính
            </label>
            <input
              id="ai-chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.nativeEvent.isComposing) {
                  e.preventDefault();
                }
              }}
              placeholder="Hỏi AI về cách tiết kiệm, phân bổ hoặc mua sắm..."
              className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-4 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors duration-200 disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Gửi</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
