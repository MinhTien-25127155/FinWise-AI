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
  Trash2,
  ChevronDown,
  ChevronUp,
  Mic,
  MicOff,
} from "lucide-react";

interface SpeechRecEvent {
  results: {
    length: number;
    [index: number]: { 0: { transcript: string } };
  };
}

interface SpeechRecInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
import { formatCompactVND, formatVND, getMonthKey } from "@/lib/format";
import { HealthScoreRing } from "@/components/HealthScoreRing";
import { MarkdownText } from "@/components/MarkdownText";
import { useToast } from "@/components/ToastProvider";
import type { DashboardPayload } from "@/types/finance";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: "GEMINI" | "LOCAL_FALLBACK" | string | null;
}

const WELCOME_MSG: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Xin chào! Tôi là **FinWise AI Coach** — Trợ lý tài chính cá nhân của bạn.\n\nTôi đã đọc dữ liệu thu chi, các hũ ngân sách và cảnh báo tháng này. Mọi hội thoại sẽ được **lưu tự động trên Cloud DB** để bạn xem lại trên mọi thiết bị.",
};

const QUICK_PROMPTS = [
  "Tháng này tôi đang lãng phí tiền ở đâu nhất?",
  "Phương pháp chia tiền nào hợp với tôi nhất?",
  "Mua món 10tr cần để dành bao lâu?",
  "Kế hoạch cắt giảm chi tiêu cuối tháng",
];

export default function AdvisorPage() {
  const { pushToast } = useToast();
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MSG]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [mobileHealthOpen, setMobileHealthOpen] = useState(false);
  const msgSeqRef = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<SpeechRecInstance | null>(null);
  const voiceBufRef = useRef("");

  useEffect(() => {
    return () => {
      try {
        recRef.current?.abort();
      } catch {
        // ignore cleanup error
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [dashRes, histRes] = await Promise.all([
        fetch(`/api/dashboard?month=${getMonthKey()}`, { cache: "no-store" }),
        fetch("/api/ai/chat", { cache: "no-store" }),
      ]);
      if (dashRes.ok && !cancelled) {
        setDashboard(await dashRes.json());
      }
      if (histRes.ok && !cancelled) {
        const hist = await histRes.json();
        if (Array.isArray(hist.messages) && hist.messages.length > 0) {
          setMessages([WELCOME_MSG, ...hist.messages]);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  const sendQuestion = async (text: string) => {
    const q = text.trim();
    if (!q || sending) return;

    msgSeqRef.current += 1;
    const optimisticId = `u-${msgSeqRef.current}`;
    setMessages((prev) => [...prev, { id: optimisticId, role: "user", content: q }]);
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
          id: data.assistantMessage?.id ?? `a-${msgSeqRef.current}`,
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

  const handleClearHistory = async () => {
    if (!window.confirm("Xóa toàn bộ lịch sử trò chuyện với Trợ lý AI?")) return;
    const res = await fetch("/api/ai/chat", { method: "DELETE" });
    if (res.ok) {
      setMessages([WELCOME_MSG]);
      pushToast({ tone: "info", title: "Đã xóa lịch sử trò chuyện AI" });
    }
  };

  const toggleVoiceChat = () => {
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        setListening(false);
      }
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      pushToast({
        tone: "info",
        title: "Trình duyệt chưa hỗ trợ giọng nói",
        description: "Hãy dùng Chrome, Edge hoặc Safari mới nhất.",
      });
      return;
    }

    voiceBufRef.current = "";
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
      voiceBufRef.current = cleaned;
      if (cleaned) setInput(cleaned);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => {
      setListening(false);
      const finalQ = voiceBufRef.current.trim();
      if (finalQ) void sendQuestion(finalQ);
    };
    recRef.current = rec;
    try {
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <div className="space-y-3.5 sm:space-y-6">
      <div className="hidden md:block">
        <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight">
          Trợ Lý AI Cố Vấn Tài Chính (AI Coach)
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Chấm điểm Sức khỏe Tài chính (0–100), định dạng Markdown trực quan và tự động lưu lịch sử tư vấn.
        </p>
      </div>

      {/* Mobile Compact Collapsible Health Strip (so Chat sits immediately above the fold) */}
      {dashboard && (
        <div className="lg:hidden surface-card rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setMobileHealthOpen((v) => !v)}
            aria-expanded={mobileHealthOpen}
            className="w-full min-h-[52px] px-4 py-2.5 flex items-center justify-between gap-2 text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-9 w-9 rounded-xl bg-blue-600/12 text-blue-600 dark:text-blue-400 font-bold text-sm tabular-nums flex items-center justify-center shrink-0">
                {Math.round(dashboard.healthScore.totalScore)}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">
                  Sức khỏe Tài chính: {dashboard.healthScore.grade}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  Thu {formatCompactVND(dashboard.kpis.totalIncome)} · Chi{" "}
                  {formatCompactVND(dashboard.kpis.totalExpense)} ·{" "}
                  {dashboard.alerts.length} cảnh báo
                </p>
              </div>
            </div>
            <span className="h-8 w-8 rounded-lg bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
              {mobileHealthOpen ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
          </button>

          {mobileHealthOpen && (
            <div className="px-4 pb-4 pt-2 border-t border-[var(--border-subtle)] space-y-3.5">
              <HealthScoreRing
                score={dashboard.healthScore.totalScore}
                grade={dashboard.healthScore.grade}
                size={96}
              />
              <div className="grid grid-cols-2 gap-2.5">
                {Object.values(dashboard.healthScore.pillars).map((p) => (
                  <div key={p.label} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[var(--text-secondary)] truncate">
                        {p.label}
                      </span>
                      <span className="font-bold tabular-nums shrink-0">
                        {p.score}/{p.max}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600"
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
                  <p className="text-[var(--text-secondary)]">
                    {dashboard.healthScore.optimizationSuggestion}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Desktop Left Sidebar: Financial Health Score & Real Context */}
        <aside className="hidden lg:block lg:col-span-4 space-y-4">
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

        {/* Chat Panel — Full-Height Mobile-First Conversational Experience */}
        <section
          aria-label="Khung chat cố vấn AI"
          className="lg:col-span-8 surface-card rounded-3xl flex flex-col h-[calc(100dvh-15.25rem)] min-h-[440px] lg:h-[74vh] lg:min-h-[560px] overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-teal-500 to-sky-600 text-white shadow-sm shadow-teal-600/25 flex items-center justify-center shrink-0">
                <Bot className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">FinWise AI Coach</p>
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  {dashboard?.profile.hasGeminiKey
                    ? "Gemini 2.5 Flash · Cloud Sync"
                    : "Cố vấn Định lượng · Cloud Sync"}
                </p>
              </div>
            </div>
            {messages.length > 1 && (
              <button
                type="button"
                onClick={handleClearHistory}
                aria-label="Xóa lịch sử trò chuyện"
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] hover:bg-rose-500/10 hover:text-rose-600 text-xs font-semibold text-[var(--text-muted)] shrink-0 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Xóa lịch sử</span>
              </button>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-3.5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[85%] rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-sm rounded-br-sm"
                      : "bg-[var(--bg-surface-solid)] text-[var(--text-primary)] border border-[var(--border-subtle)] rounded-bl-sm shadow-xs"
                  }`}
                >
                  {m.role === "assistant" ? (
                    <MarkdownText content={m.content} />
                  ) : (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  )}
                  {m.mode && (
                    <div className="mt-2 pt-1.5 border-t border-[var(--border-subtle)] flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                      <Cpu className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {m.mode === "GEMINI"
                          ? "Gemini 2.5 Flash"
                          : "Công thức Định lượng FinWise"}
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
                  <span>Đang phân tích dữ liệu tài chính...</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Quick Prompts — Horizontal Scroll on Mobile so Input stays visible */}
          <div className="px-3.5 sm:px-5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 shrink-0">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar sm:flex-wrap sm:overflow-visible">
              <Sparkles
                className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0"
                aria-hidden="true"
              />
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => sendQuestion(q)}
                  className="shrink-0 sm:shrink min-h-[34px] text-xs font-medium px-3 py-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-left active:scale-95 transition-all"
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
            className="p-3 sm:p-4 border-t border-[var(--border-subtle)] flex items-center gap-2 shrink-0"
          >
            <label htmlFor="ai-chat-input" className="sr-only">
              Đặt câu hỏi tài chính
            </label>
            <input
              id="ai-chat-input"
              type="text"
              enterKeyHint="send"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.nativeEvent.isComposing) {
                  e.preventDefault();
                }
              }}
              placeholder={
                listening
                  ? "Đang nghe câu hỏi tiếng Việt..."
                  : "Hỏi AI về tiết kiệm, phân bổ..."
              }
              className="flex-1 min-w-0 min-h-[46px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-base sm:text-sm"
            />
            <button
              type="button"
              onClick={toggleVoiceChat}
              disabled={sending}
              aria-label={listening ? "Dừng ghi âm" : "Hỏi AI bằng giọng nói tiếng Việt"}
              aria-pressed={listening}
              className={`min-h-[46px] min-w-[46px] inline-flex items-center justify-center rounded-2xl border shrink-0 active:scale-95 transition-all ${
                listening
                  ? "border-rose-500 bg-rose-600 text-white animate-pulse shadow-md shadow-rose-600/30"
                  : "border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-teal-700 dark:text-teal-300"
              }`}
            >
              {listening ? (
                <MicOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Gửi câu hỏi"
              className="min-h-[46px] min-w-[46px] sm:px-5 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-sm font-semibold active:scale-95 transition-all duration-150 disabled:opacity-50 shrink-0"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Gửi</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
