"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Save,
  RotateCcw,
  Trash2,
  Plus,
  KeyRound,
  Sun,
  Moon,
  Monitor,
  ShieldCheck,
  Download,
  Upload,
  Smartphone,
  Wallet,
  Sparkles,
  Send,
  Bell,
  Lock,
  Webhook,
  FileText,
} from "lucide-react";
import { useTheme, type ThemeChoice } from "@/components/ThemeProvider";
import { useToast } from "@/components/ToastProvider";
import { useAppLock } from "@/components/AppLockProvider";
import { IconBadge } from "@/components/IconBadge";
import { formatVND } from "@/lib/format";
import type { CategoryDTO, CategoryRuleDTO, WalletDTO } from "@/types/finance";

export default function SettingsPage() {
  const { choice, setTheme } = useTheme();
  const { pushToast } = useToast();
  const { lockNow, refreshPinStatus } = useAppLock();

  const [name, setName] = useState("Minh Anh");
  const [monthlyIncomeGoal, setMonthlyIncomeGoal] = useState(25000000);
  const [minSavingsRatePercent, setMinSavingsRatePercent] = useState(20);
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [hasCustomApiKey, setHasCustomApiKey] = useState(false);
  const [envHasApiKey, setEnvHasApiKey] = useState(false);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [wallets, setWallets] = useState<WalletDTO[]>([]);
  const [walletDrafts, setWalletDrafts] = useState<
    Record<string, { name: string; initialBalance: number }>
  >({});
  const [savingWalletId, setSavingWalletId] = useState<string | null>(null);
  const [learnedRules, setLearnedRules] = useState<CategoryRuleDTO[]>([]);

  // Telegram Bot settings
  const [telegramBotToken, setTelegramBotToken] = useState("");
  const [hasTelegramToken, setHasTelegramToken] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState("");
  const [telegramDigestEnabled, setTelegramDigestEnabled] = useState(false);
  const [hasTelegramWebhook, setHasTelegramWebhook] = useState(false);
  const [savingTelegram, setSavingTelegram] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [enablingWebhook, setEnablingWebhook] = useState(false);

  // App Lock PIN
  const [hasAppPin, setHasAppPin] = useState(false);
  const [newPin, setNewPin] = useState("");
  const [savingPin, setSavingPin] = useState(false);

  // Add custom wallet
  const [newWalletName, setNewWalletName] = useState("");
  const [newWalletMethod, setNewWalletMethod] = useState("BANK_TRANSFER");
  const [newWalletInitial, setNewWalletInitial] = useState("0");
  const [creatingWallet, setCreatingWallet] = useState(false);

  // Change password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [saving, setSaving] = useState(false);
  const [reloadSeq, setReloadSeq] = useState(0);

  // New category form
  const [newCatName, setNewCatName] = useState("");
  const [newCatType, setNewCatType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [newCatBucketType, setNewCatBucketType] = useState("DISCRETIONARY");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (res.ok && !cancelled) {
        const json = await res.json();
        setName(json.profile.name);
        setMonthlyIncomeGoal(json.profile.monthlyIncomeGoal);
        setMinSavingsRatePercent(json.profile.minSavingsRatePercent);
        setHasCustomApiKey(json.profile.hasCustomApiKey);
        setEnvHasApiKey(json.profile.envHasApiKey);
        setHasTelegramToken(Boolean(json.profile.hasTelegramToken));
        setTelegramChatId(json.profile.telegramChatId ?? "");
        setTelegramDigestEnabled(Boolean(json.profile.telegramDigestEnabled));
        setHasTelegramWebhook(Boolean(json.profile.hasTelegramWebhook));
        setHasAppPin(Boolean(json.profile.hasAppPin));
        setCategories(json.categories ?? []);
        const ws: WalletDTO[] = json.wallets ?? [];
        setWallets(ws);
        setWalletDrafts(
          Object.fromEntries(
            ws.map((w) => [w.id, { name: w.name, initialBalance: w.initialBalance }])
          )
        );
        setLearnedRules(json.learnedRules ?? []);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadSeq]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name,
        monthlyIncomeGoal,
        minSavingsRatePercent,
      };
      if (geminiApiKey.trim()) {
        payload.geminiApiKey = geminiApiKey.trim();
      }
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setGeminiApiKey("");
        setReloadSeq((s) => s + 1);
        pushToast({
          tone: "success",
          title: "Đã lưu cài đặt cá nhân",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "createCategory",
        name: newCatName.trim(),
        type: newCatType,
        targetBucketType: newCatBucketType,
      }),
    });
    if (res.ok) {
      setNewCatName("");
      setReloadSeq((s) => s + 1);
      pushToast({
        tone: "success",
        title: `Đã thêm danh mục "${newCatName.trim()}"`,
      });
    }
  };

  const handleDeleteCategory = async (cat: CategoryDTO) => {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "deleteCategory",
        categoryId: cat.id,
      }),
    });
    if (res.ok) {
      setReloadSeq((s) => s + 1);
      pushToast({ tone: "info", title: `Đã xóa danh mục "${cat.name}"` });
    }
  };

  const handleSaveWallet = async (wallet: WalletDTO) => {
    const draft = walletDrafts[wallet.id];
    if (!draft) return;
    setSavingWalletId(wallet.id);
    try {
      const res = await fetch("/api/wallets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: wallet.id,
          name: draft.name,
          initialBalance: draft.initialBalance,
        }),
      });
      if (res.ok) {
        setReloadSeq((s) => s + 1);
        pushToast({
          tone: "success",
          title: `Đã cập nhật ví "${draft.name}"`,
        });
      }
    } finally {
      setSavingWalletId(null);
    }
  };

  const handleCreateWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWalletName.trim()) return;
    setCreatingWallet(true);
    try {
      const res = await fetch("/api/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newWalletName.trim(),
          paymentMethod: newWalletMethod,
          initialBalance: Number(newWalletInitial) || 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setNewWalletName("");
        setNewWalletInitial("0");
        setReloadSeq((s) => s + 1);
        pushToast({ tone: "success", title: "Đã thêm ví mới!" });
      } else {
        pushToast({ tone: "danger", title: data.error || "Không thể thêm ví." });
      }
    } finally {
      setCreatingWallet(false);
    }
  };

  const handleDeleteWallet = async (w: WalletDTO) => {
    if (!window.confirm(`Xóa ví "${w.name}"? Các giao dịch cũ vẫn được giữ nguyên.`)) {
      return;
    }
    const res = await fetch(`/api/wallets?id=${encodeURIComponent(w.id)}`, {
      method: "DELETE",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setReloadSeq((s) => s + 1);
      pushToast({ tone: "info", title: `Đã xóa ví "${w.name}"` });
    } else {
      pushToast({ tone: "danger", title: data.error || "Không thể xóa ví." });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      pushToast({ tone: "danger", title: "Mật khẩu mới cần tối thiểu 6 ký tự" });
      return;
    }
    if (newPassword !== confirmPassword) {
      pushToast({ tone: "danger", title: "Xác nhận mật khẩu chưa khớp" });
      return;
    }
    setSavingPassword(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        pushToast({ tone: "success", title: "Đã đổi mật khẩu tài khoản thành công!" });
      } else {
        pushToast({
          tone: "danger",
          title: "Đổi mật khẩu thất bại",
          description: data.error,
        });
      }
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDeleteRule = async (rule: CategoryRuleDTO) => {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "deleteRule", ruleId: rule.id }),
    });
    if (res.ok) {
      setReloadSeq((s) => s + 1);
      pushToast({
        tone: "info",
        title: `Đã quên quy tắc "${rule.keyword}"`,
      });
    }
  };

  const handleSaveTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTelegram(true);
    try {
      const payload: Record<string, unknown> = {
        telegramChatId: telegramChatId.trim(),
        telegramDigestEnabled,
      };
      if (telegramBotToken.trim()) {
        payload.telegramBotToken = telegramBotToken.trim();
      }
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setTelegramBotToken("");
        setReloadSeq((s) => s + 1);
        pushToast({
          tone: "success",
          title: "Đã lưu cấu hình Telegram Bot",
        });
      }
    } finally {
      setSavingTelegram(false);
    }
  };

  const handleTestTelegram = async () => {
    setTestingTelegram(true);
    try {
      const res = await fetch("/api/telegram/test", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        pushToast({
          tone: "success",
          title: "Đã gửi tin nhắn thử tới Telegram!",
        });
      } else {
        pushToast({
          tone: "danger",
          title: "Gửi Telegram thất bại",
          description: data.error || "Hãy kiểm tra lại Bot Token & Chat ID.",
        });
      }
    } finally {
      setTestingTelegram(false);
    }
  };

  const handleEnableWebhook = async () => {
    setEnablingWebhook(true);
    try {
      const res = await fetch("/api/telegram/webhook/setup", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setReloadSeq((s) => s + 1);
        pushToast({
          tone: "success",
          title: "Đã bật ghi chép 2 chiều qua Telegram!",
          description: "Giờ bạn có thể nhắn thẳng giao dịch hoặc gửi ảnh hóa đơn vào Bot.",
        });
      } else {
        pushToast({
          tone: "danger",
          title: "Không thể bật Webhook 2 chiều",
          description: data.error,
        });
      }
    } finally {
      setEnablingWebhook(false);
    }
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(newPin.trim())) {
      pushToast({
        tone: "danger",
        title: "Mã PIN phải gồm 4–6 chữ số",
      });
      return;
    }
    setSavingPin(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setPin", pin: newPin.trim() }),
      });
      if (res.ok) {
        setNewPin("");
        setReloadSeq((s) => s + 1);
        await refreshPinStatus();
        pushToast({
          tone: "success",
          title: "Đã bật khóa ứng dụng bằng mã PIN!",
        });
      }
    } finally {
      setSavingPin(false);
    }
  };

  const handleRemovePin = async () => {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "removePin" }),
    });
    if (res.ok) {
      setReloadSeq((s) => s + 1);
      await refreshPinStatus();
      pushToast({ tone: "info", title: "Đã tắt khóa ứng dụng bằng mã PIN" });
    }
  };

  const handleDataAction = async (action: "seedDemo" | "clearData") => {
    const confirmText =
      action === "seedDemo"
        ? "Nạp lại toàn bộ dữ liệu mẫu (sẽ thay thế các giao dịch hiện tại)?"
        : "Xóa toàn bộ lịch sử giao dịch và cảnh báo hiện có?";
    if (!window.confirm(confirmText)) return;

    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      setReloadSeq((s) => s + 1);
      pushToast({
        tone: "success",
        title:
          action === "seedDemo"
            ? "Đã nạp dữ liệu mẫu thành công!"
            : "Đã xóa toàn bộ giao dịch!",
      });
    }
  };

  const handleRestoreJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !window.confirm(
        `Khôi phục dữ liệu từ tệp "${file.name}"? Dữ liệu giao dịch hiện tại của tài khoản sẽ được thay thế bằng bản sao lưu.`
      )
    ) {
      e.target.value = "";
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (res.ok) {
        setReloadSeq((s) => s + 1);
        pushToast({
          tone: "success",
          title: "Khôi phục dữ liệu JSON thành công!",
          description: `Đã nạp ${data.restored.transactions} giao dịch, ${data.restored.recurringBills} hóa đơn định kỳ và ${data.restored.savingsGoals} mục tiêu.`,
        });
      } else {
        pushToast({
          tone: "danger",
          title: "Lỗi khôi phục bản sao lưu",
          description: data.error,
        });
      }
    } catch {
      pushToast({
        tone: "danger",
        title: "Tệp JSON không hợp lệ",
      });
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="hidden md:block">
        <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight">
          Cài Đặt Hệ Thống
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Thiết lập mục tiêu thu nhập, tỷ lệ tiết kiệm, giao diện, danh mục và dữ liệu mẫu.
        </p>
      </div>

      {/* Security & Privacy Assurance */}
      <section className="surface-card rounded-[20px] p-4.5 flex items-center gap-3.5 border-emerald-500/25 bg-emerald-500/[0.04]">
        <div className="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
            Cloud Sync · Neon PostgreSQL &amp; Phiên Đăng Nhập Bảo Mật
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
            Toàn bộ giao dịch, ví tiền, hũ ngân sách và quy tắc AI được tách biệt hoàn toàn theo từng tài khoản, bảo vệ bằng cookie phiên mã hóa HMAC và đồng bộ trực tiếp giữa điện thoại &amp; máy tính.
          </p>
        </div>
      </section>

      {/* Theme Selector */}
      <section className="surface-card rounded-[20px] p-5 space-y-3.5">
        <h2 className="text-base font-bold tracking-tight">
          Giao diện (Light / Dark Mode)
        </h2>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {(
            [
              { value: "system", label: "Hệ thống", Icon: Monitor },
              { value: "light", label: "Sáng", Icon: Sun },
              { value: "dark", label: "Tối", Icon: Moon },
            ] as Array<{
              value: ThemeChoice;
              label: string;
              Icon: typeof Sun;
            }>
          ).map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setTheme(value)}
              aria-pressed={choice === value}
              className={`min-h-[48px] flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-2 sm:px-3 rounded-xl border text-xs sm:text-sm font-semibold active:scale-95 transition-all duration-150 ${
                choice === value
                  ? "border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)]"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Profile, Goals & API Key */}
      <form
        onSubmit={handleSaveProfile}
        className="surface-card rounded-[20px] p-5 space-y-4"
      >
        <h2 className="text-base font-bold tracking-tight">
          Mục tiêu Tài chính &amp; AI Key
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="st-name" className="block text-xs font-semibold mb-1.5">
              Tên hiển thị
            </label>
            <input
              id="st-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="st-goal" className="block text-xs font-semibold mb-1.5">
              Mục tiêu thu nhập tháng ({formatVND(monthlyIncomeGoal)})
            </label>
            <input
              id="st-goal"
              type="number"
              min={0}
              step={500000}
              value={monthlyIncomeGoal}
              onChange={(e) => setMonthlyIncomeGoal(Number(e.target.value) || 0)}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="st-sav" className="block text-xs font-semibold mb-1.5">
              Tỷ lệ tiết kiệm tối thiểu (%)
            </label>
            <input
              id="st-sav"
              type="number"
              min={1}
              max={90}
              value={minSavingsRatePercent}
              onChange={(e) =>
                setMinSavingsRatePercent(Number(e.target.value) || 20)
              }
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label
              htmlFor="st-apikey"
              className="text-xs font-semibold flex items-center gap-1.5"
            >
              <KeyRound
                className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400"
                aria-hidden="true"
              />
              <span>Google Gemini API Key (Tùy chọn)</span>
            </label>
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                hasCustomApiKey || envHasApiKey
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
              }`}
            >
              {hasCustomApiKey || envHasApiKey
                ? "Đã cấu hình Gemini API"
                : "Đang chạy Local Smart Fallback"}
            </span>
          </div>
          <input
            id="st-apikey"
            name="geminiApiKey"
            type="password"
            autoComplete="off"
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            placeholder={
              hasCustomApiKey
                ? "Đã lưu key (nhập mới nếu muốn thay thế)"
                : "Dán AIza... nếu muốn bật Gemini 2.5 Flash & OCR ảnh hóa đơn"
            }
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-sm font-semibold active:scale-[0.98] transition-all duration-150"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? "Đang lưu..." : "Lưu cài đặt"}</span>
          </button>
        </div>
      </form>

      {/* Multi-Wallet Balances Management */}
      <section id="wallets" className="surface-card rounded-[20px] p-5 space-y-4 scroll-mt-20">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-teal-500/12 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <Wallet className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold tracking-tight">
              Quản lý Ví &amp; Số Dư Ban Đầu
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Nhập số dư thực tế ban đầu của từng ví — số dư hiện tại sẽ tự động cộng/trừ theo giao dịch.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {wallets.map((w) => {
            const draft = walletDrafts[w.id] ?? {
              name: w.name,
              initialBalance: w.initialBalance,
            };
            return (
              <div
                key={w.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <IconBadge
                      name={w.icon}
                      color={w.color}
                      size={16}
                      className="h-9 w-9 rounded-xl shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{w.name}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Hiện tại:{" "}
                        <strong
                          className={`tabular-nums ${
                            w.currentBalance < 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          {formatVND(w.currentBalance)}
                        </strong>
                      </p>
                    </div>
                  </div>
                  {wallets.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteWallet(w)}
                      aria-label={`Xóa ví ${w.name}`}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2">
                  <input
                    type="text"
                    aria-label={`Tên ví ${w.name}`}
                    value={draft.name}
                    onChange={(e) =>
                      setWalletDrafts((prev) => ({
                        ...prev,
                        [w.id]: { ...draft, name: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-semibold"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step={100000}
                      aria-label={`Số dư ban đầu của ${w.name}`}
                      value={draft.initialBalance}
                      onChange={(e) =>
                        setWalletDrafts((prev) => ({
                          ...prev,
                          [w.id]: {
                            ...draft,
                            initialBalance: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="flex-1 min-w-0 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-bold tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={savingWalletId === w.id}
                      onClick={() => handleSaveWallet(w)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 text-white text-xs font-semibold active:scale-95 transition-all shrink-0 disabled:opacity-50"
                    >
                      {savingWalletId === w.id ? "..." : "Lưu"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Custom Wallet Form */}
        <form
          onSubmit={handleCreateWallet}
          className="pt-3 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-12 gap-2.5"
        >
          <input
            type="text"
            placeholder="Tên ví mới (VD: Vietcombank, MoMo, Visa VIB...)"
            value={newWalletName}
            onChange={(e) => setNewWalletName(e.target.value)}
            className="sm:col-span-5 min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-xs font-medium"
          />
          <select
            aria-label="Nhóm ví"
            value={newWalletMethod}
            onChange={(e) => setNewWalletMethod(e.target.value)}
            className="sm:col-span-3 min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-2.5 py-2 text-xs font-medium"
          >
            <option value="BANK_TRANSFER">Ngân hàng</option>
            <option value="CASH">Tiền mặt</option>
            <option value="E_WALLET">Ví điện tử</option>
            <option value="CREDIT_CARD">Thẻ tín dụng</option>
          </select>
          <input
            type="number"
            step={100000}
            aria-label="Số dư đầu kỳ ví mới"
            placeholder="Số dư đầu kỳ"
            value={newWalletInitial}
            onChange={(e) => setNewWalletInitial(e.target.value)}
            className="sm:col-span-2 min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-xs font-bold tabular-nums"
          />
          <button
            type="submit"
            disabled={creatingWallet || !newWalletName.trim()}
            className="sm:col-span-2 min-h-[42px] inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{creatingWallet ? "..." : "Thêm ví"}</span>
          </button>
        </form>
      </section>

      {/* Learned AI Categorization Rules */}
      <section className="surface-card rounded-[20px] p-5 space-y-3.5">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold tracking-tight">
              AI Tự Học Quy Tắc Phân Loại ({learnedRules.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Mỗi lần bạn lưu hoặc sửa chi tiêu, hệ thống tự nhớ tên quán/dịch vụ để tự điền chuẩn danh mục &amp; hũ cho lần sau.
            </p>
          </div>
        </div>

        {learnedRules.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] italic">
            Chưa có quy tắc nào được học. Hãy ghi thêm vài giao dịch, AI sẽ tự ghi nhớ thói quen chi tiêu của bạn.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {learnedRules.map((rule) => (
              <div
                key={rule.id}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3.5 py-1.5 text-xs shadow-xs"
              >
                <span className="font-bold text-teal-700 dark:text-teal-300">
                  {rule.keyword}
                </span>
                <span className="text-[var(--text-muted)]">→</span>
                <span className="font-medium">
                  {rule.categoryName ?? "Danh mục"}
                  {rule.bucketName ? ` · ${rule.bucketName}` : ""}
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)] tabular-nums">
                  ×{rule.hitCount}
                </span>
                <button
                  type="button"
                  onClick={() => handleDeleteRule(rule)}
                  aria-label={`Xóa quy tắc ${rule.keyword}`}
                  className="h-7 w-7 -mr-1.5 inline-flex items-center justify-center rounded-full text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Telegram Bot Daily Reminders & Weekly Digest */}
      <form
        onSubmit={handleSaveTelegram}
        className="surface-card rounded-[20px] p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold tracking-tight">
                Nhắc Hóa Đơn &amp; Tổng Kết Qua Telegram Bot
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Nhận cảnh báo hóa đơn sắp đến hạn, vượt chi &amp; báo cáo sáng Thứ 2 (08:00) trực tiếp trên Telegram.
              </p>
            </div>
          </div>
          <span
            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
              hasTelegramToken && telegramChatId
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
            }`}
          >
            {hasTelegramToken && telegramChatId ? "Đã kết nối Bot" : "Chưa cấu hình"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="tg-token" className="block text-xs font-semibold mb-1.5">
              Telegram Bot Token (từ @BotFather)
            </label>
            <input
              id="tg-token"
              name="telegramBotToken"
              type="password"
              autoComplete="off"
              value={telegramBotToken}
              onChange={(e) => setTelegramBotToken(e.target.value)}
              placeholder={
                hasTelegramToken
                  ? "Đã lưu Bot Token (nhập mới để đổi)"
                  : "123456789:ABCdefGHIjklMNO..."
              }
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="tg-chat" className="block text-xs font-semibold mb-1.5">
              Telegram Chat ID (lấy từ @userinfobot)
            </label>
            <input
              id="tg-chat"
              type="text"
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
              placeholder="VD: 123456789"
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer select-none">
          <input
            type="checkbox"
            checked={telegramDigestEnabled}
            onChange={(e) => setTelegramDigestEnabled(e.target.checked)}
            className="h-4 w-4 rounded accent-teal-600"
          />
          <span>Bật gửi thông báo tự động hàng ngày (08:00 giờ VN) khi có hóa đơn/cảnh báo &amp; tổng kết Thứ 2</span>
        </label>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center sm:justify-end gap-2.5">
          <button
            type="button"
            disabled={enablingWebhook || !hasTelegramToken || !telegramChatId}
            onClick={handleEnableWebhook}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-teal-500/35 bg-teal-500/10 hover:bg-teal-500/18 text-teal-800 dark:text-teal-200 text-xs sm:text-sm font-semibold active:scale-95 transition-all disabled:opacity-50"
          >
            <Webhook className="h-4 w-4" aria-hidden="true" />
            <span>
              {enablingWebhook
                ? "Đang kích hoạt..."
                : hasTelegramWebhook
                  ? "Cập nhật Webhook 2 chiều"
                  : "Bật ghi chép 2 chiều (Webhook)"}
            </span>
          </button>
          <button
            type="button"
            disabled={testingTelegram || !hasTelegramToken || !telegramChatId}
            onClick={handleTestTelegram}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs sm:text-sm font-semibold active:scale-95 transition-all disabled:opacity-50"
          >
            <Send className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <span>{testingTelegram ? "Đang gửi..." : "Gửi thử Telegram ngay"}</span>
          </button>
          <button
            type="submit"
            disabled={savingTelegram}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-xs sm:text-sm font-semibold active:scale-[0.98] transition-all disabled:opacity-50"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{savingTelegram ? "Đang lưu..." : "Lưu Telegram"}</span>
          </button>
        </div>
      </form>

      {/* Quick App Lock (4-6 Digit PIN) */}
      <form
        onSubmit={handleSetPin}
        className="surface-card rounded-[20px] p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-teal-500/12 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Lock className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold tracking-tight">
                Khóa Ứng Dụng Nhanh Bằng Mã PIN
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Tự động khóa sau 5 phút rảnh hoặc bấm biểu tượng ổ khóa trên thanh trên cùng để che số dư ngay.
              </p>
            </div>
          </div>
          <span
            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
              hasAppPin
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
            }`}
          >
            {hasAppPin ? "Đang bật khóa PIN" : "Chưa bật"}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            id="st-pin"
            name="appPin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            placeholder={hasAppPin ? "Nhập mã PIN mới (4–6 số)" : "Nhập mã PIN 4–6 chữ số"}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
            className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-sm font-bold tracking-widest tabular-nums"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={savingPin || newPin.length < 4}
              className="flex-1 sm:flex-none min-h-[44px] px-4 py-2 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white text-xs sm:text-sm font-semibold active:scale-95 transition-all disabled:opacity-50"
            >
              {hasAppPin ? "Đổi PIN" : "Bật khóa PIN"}
            </button>
            {hasAppPin && (
              <>
                <button
                  type="button"
                  onClick={lockNow}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-teal-500/35 bg-teal-500/10 text-teal-800 dark:text-teal-200 text-xs font-semibold active:scale-95 transition-all"
                >
                  Khóa ngay
                </button>
                <button
                  type="button"
                  onClick={handleRemovePin}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rose-500/35 text-rose-600 dark:text-rose-400 text-xs font-semibold active:scale-95 transition-all"
                >
                  Tắt PIN
                </button>
              </>
            )}
          </div>
        </div>
      </form>

      {/* Change Account Password */}
      <form
        onSubmit={handleChangePassword}
        className="surface-card rounded-[20px] p-5 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <KeyRound className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold tracking-tight">
              Đổi Mật Khẩu Tài Khoản
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Cập nhật mật khẩu đăng nhập định kỳ để bảo vệ dữ liệu tài chính của bạn.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="password"
            autoComplete="current-password"
            placeholder="Mật khẩu hiện tại"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-sm"
          />
          <input
            type="password"
            autoComplete="new-password"
            placeholder="Mật khẩu mới (≥ 6 ký tự)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-sm"
          />
          <input
            type="password"
            autoComplete="new-password"
            placeholder="Nhập lại mật khẩu mới"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2 text-sm"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPassword || !currentPassword || newPassword.length < 6}
            className="min-h-[42px] px-5 py-2 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white text-xs sm:text-sm font-semibold active:scale-95 transition-all disabled:opacity-50"
          >
            {savingPassword ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
          </button>
        </div>
      </form>

      {/* Category Management */}
      <section className="surface-card rounded-[20px] p-5 space-y-4">
        <h2 className="text-base font-bold tracking-tight">
          Quản lý Danh mục Thu / Chi
        </h2>

        <form onSubmit={handleCreateCategory} className="flex flex-wrap gap-2.5">
          <input
            type="text"
            placeholder="Tên danh mục mới..."
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            className="flex-1 min-w-[180px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 text-sm"
          />
          <select
            aria-label="Loại danh mục"
            value={newCatType}
            onChange={(e) =>
              setNewCatType(e.target.value === "INCOME" ? "INCOME" : "EXPENSE")
            }
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2.5 text-sm font-medium"
          >
            <option value="EXPENSE">Chi tiêu</option>
            <option value="INCOME">Thu nhập</option>
          </select>
          {newCatType === "EXPENSE" && (
            <select
              aria-label="Hũ mặc định cho danh mục"
              value={newCatBucketType}
              onChange={(e) => setNewCatBucketType(e.target.value)}
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2.5 text-sm font-medium"
            >
              <option value="ESSENTIAL">Nhóm Thiết yếu</option>
              <option value="DISCRETIONARY">Nhóm Hưởng thụ</option>
              <option value="SAVINGS">Nhóm Tiết kiệm</option>
              <option value="GIVE">Nhóm Cho đi</option>
            </select>
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors duration-200"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <div
              key={c.id}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3.5 py-1.5 text-xs shadow-xs"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: c.color }}
              />
              <span className="font-semibold">{c.name}</span>
              <span className="text-[11px] text-[var(--text-muted)]">
                ({c.type === "INCOME" ? "Thu" : "Chi"})
              </span>
              <button
                type="button"
                onClick={() => handleDeleteCategory(c)}
                aria-label={`Xóa danh mục ${c.name}`}
                className="h-8 w-8 -mr-2 inline-flex items-center justify-center rounded-full text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* JSON Backup & Restore + PWA Install */}
      <section className="surface-card rounded-[20px] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-base font-bold tracking-tight">
              Sao lưu &amp; Khôi phục JSON (Backup / Restore)
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              Xuất toàn bộ giao dịch, hóa đơn định kỳ, mục tiêu tiết kiệm, công nợ &amp; lịch sử AI thành 1 tệp `.json` duy nhất để lưu trữ hoặc chuyển máy an toàn.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2.5 sm:gap-3">
          <Link
            href="/report"
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-sm font-semibold active:scale-[0.98] transition-all duration-150"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>Báo cáo tổng kết tháng (PDF)</span>
          </Link>
          <a
            href="/api/backup"
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md shadow-emerald-600/25 text-sm font-semibold active:scale-[0.98] transition-all duration-150"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Tải xuống bản sao lưu (.JSON)</span>
          </a>
          <label className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-sm font-semibold cursor-pointer active:scale-[0.98] transition-all duration-150">
            <Upload className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>Khôi phục từ tệp .JSON</span>
            <input
              type="file"
              accept="application/json,.json"
              onChange={handleRestoreJson}
              className="sr-only"
            />
          </label>
        </div>
      </section>

      {/* PWA Mobile Install Guide */}
      <section className="surface-card rounded-[20px] p-5 flex items-start gap-3.5">
        <div className="h-10 w-10 rounded-xl bg-blue-600/12 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
          <Smartphone className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-sm font-bold">
            Cài đặt như App điện thoại (PWA Ready)
          </h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            FinWise AI đã cấu hình sẵn Web App Manifest &amp; biểu tượng chuẩn. Trên <strong>Chrome/Edge (Android/Desktop)</strong> chọn biểu tượng <em>Cài đặt ứng dụng</em> trên thanh địa chỉ; trên <strong>Safari (iPhone/iPad)</strong> chọn <em>Chia sẻ → Thêm vào Màn hình chính</em> để mở nhanh trong 3 giây.
          </p>
        </div>
      </section>

      {/* Demo Data & Reset */}
      <section className="surface-card rounded-[20px] p-5 space-y-3">
        <h2 className="text-base font-bold tracking-tight">
          Quản lý Dữ liệu (Demo &amp; Reset)
        </h2>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Khôi phục nhanh bộ dữ liệu mẫu Việt Nam (25tr thu nhập, 17 giao dịch chi tiêu, kích hoạt sẵn cảnh báo Xài quá độ &amp; Tiết kiệm chưa đủ) hoặc xóa sạch để bắt đầu ghi chép mới.
        </p>
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2.5 sm:gap-3 pt-1">
          <button
            type="button"
            onClick={() => handleDataAction("seedDemo")}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-sm font-semibold active:scale-[0.98] transition-all duration-150"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Nạp dữ liệu mẫu (Demo Data)</span>
          </button>
          <button
            type="button"
            onClick={() => handleDataAction("clearData")}
            className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-sm font-semibold active:scale-[0.98] transition-all duration-150"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Xóa dữ liệu giao dịch</span>
          </button>
        </div>
      </section>
    </div>
  );
}
