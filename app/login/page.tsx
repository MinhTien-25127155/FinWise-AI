"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  WalletCards,
  LogIn,
  UserPlus,
  ShieldCheck,
  Sparkles,
  Loader2,
  AlertCircle,
  Eye,
  EyeOff,
} from "lucide-react";
import { useToast } from "@/components/ToastProvider";

export default function LoginPage() {
  const router = useRouter();
  const { pushToast } = useToast();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("demo@finwise.vn");
  const [password, setPassword] = useState("123456");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login" ? { email, password } : { name, email, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể xác thực tài khoản.");
        return;
      }

      pushToast({
        tone: "success",
        title:
          mode === "login"
            ? `Chào mừng ${data.user.name} quay lại!`
            : `Đã tạo tài khoản cho ${data.user.name}!`,
      });
      router.push("/");
      router.refresh();
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoQuickLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "demo@finwise.vn", password: "123456" }),
      });
      const data = await res.json();
      if (res.ok) {
        pushToast({
          tone: "success",
          title: `Đã đăng nhập Tài khoản Demo (${data.user.name})`,
        });
        router.push("/");
        router.refresh();
      } else {
        setError(data.error || "Không thể đăng nhập Demo.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-[100dvh] flex items-center justify-center px-4 py-8"
      style={{
        paddingTop: "max(2rem, env(safe-area-inset-top, 0px))",
        paddingBottom: "max(2rem, env(safe-area-inset-bottom, 0px))",
      }}
    >
      <div className="w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-2.5">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-teal-500 via-teal-600 to-sky-600 flex items-center justify-center text-white shadow-xl shadow-teal-600/30">
            <WalletCards className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">FinWise AI</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Sổ Thu Chi Thông Minh &amp; Phân Bổ Dòng Tiền Cá Nhân
          </p>
        </div>

        {/* Auth Glass Card */}
        <div className="glass-panel rounded-[28px] p-6 sm:p-7 space-y-5">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`min-h-[44px] py-2 rounded-lg text-sm font-semibold transition-all ${
                mode === "login"
                  ? "bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setEmail("");
                setPassword("");
                setError(null);
              }}
              className={`min-h-[44px] py-2 rounded-lg text-sm font-semibold transition-all ${
                mode === "register"
                  ? "bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-sm"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Đăng ký mới
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-semibold mb-1.5">
                  Họ và tên
                </label>
                <input
                  id="auth-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  placeholder="VD: Nguyễn Minh Tiến"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold mb-1.5">
                Email
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                required
                placeholder="ban@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 text-base sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  enterKeyHint="done"
                  required
                  minLength={6}
                  placeholder="Tối thiểu 6 ký tự"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] pl-3.5 pr-12 py-2.5 text-base sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-400"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-sm font-semibold active:scale-[0.98] transition-all disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : mode === "login" ? (
                <LogIn className="h-4 w-4" aria-hidden="true" />
              ) : (
                <UserPlus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? "Đang xử lý..."
                  : mode === "login"
                    ? "Đăng nhập"
                    : "Tạo tài khoản"}
              </span>
            </button>
          </form>

          <div className="relative flex items-center justify-center">
            <span className="border-t border-[var(--border-subtle)] w-full" />
            <span className="bg-[var(--bg-surface-solid)] px-3 text-[11px] font-medium text-[var(--text-muted)] shrink-0">
              hoặc trải nghiệm ngay
            </span>
            <span className="border-t border-[var(--border-subtle)] w-full" />
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleDemoQuickLogin}
            className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 text-sm font-semibold active:scale-[0.98] transition-all"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Vào nhanh Tài khoản Demo (Minh Anh)</span>
          </button>

          <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--text-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
            <span>Mật khẩu băm Scrypt · Phiên đăng nhập HTTP-Only Cookie</span>
          </div>
        </div>
      </div>
    </div>
  );
}
