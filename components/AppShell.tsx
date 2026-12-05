"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ReceiptText,
  PieChart,
  Target,
  Bot,
  Settings,
  Sun,
  Moon,
  WalletCards,
  ShieldCheck,
  LogOut,
  LogIn,
  Lock,
  WifiOff,
  RefreshCw,
} from "lucide-react";
import { useTheme } from "./ThemeProvider";
import { useAppLock } from "./AppLockProvider";
import {
  flushOfflineQueue,
  getOfflineQueue,
  subscribeOfflineQueue,
} from "@/lib/offline-queue";

const NAV_ITEMS = [
  { href: "/", label: "Tổng quan", shortLabel: "Tổng quan", icon: LayoutDashboard },
  { href: "/transactions", label: "Sổ Giao Dịch", shortLabel: "Giao dịch", icon: ReceiptText },
  { href: "/allocation", label: "Phân Bổ Tiền", shortLabel: "Phân bổ", icon: PieChart },
  { href: "/planning", label: "Kế Hoạch & Mục Tiêu", shortLabel: "Kế hoạch", icon: Target },
  { href: "/advisor", label: "Trợ Lý AI", shortLabel: "Trợ lý", icon: Bot },
  { href: "/settings", label: "Cài Đặt", shortLabel: "Cài đặt", icon: Settings },
];

const MOBILE_TAB_ITEMS = NAV_ITEMS.slice(0, 5);

interface SessionUserInfo {
  id: string;
  email: string;
  name: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "FW";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolved, toggleTheme } = useTheme();
  const { hasPin, lockNow } = useAppLock();
  const [user, setUser] = useState<SessionUserInfo | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [offlineCount, setOfflineCount] = useState(0);
  const [syncingOffline, setSyncingOffline] = useState(false);

  useEffect(() => {
    const syncCount = () => setOfflineCount(getOfflineQueue().length);
    const updateOnline = () => setIsOffline(!navigator.onLine);
    const handleOnline = async () => {
      setIsOffline(false);
      if (getOfflineQueue().length > 0) {
        setSyncingOffline(true);
        try {
          const res = await flushOfflineQueue();
          if (res.synced > 0) router.refresh();
        } finally {
          setSyncingOffline(false);
          syncCount();
        }
      }
    };
    syncCount();
    updateOnline();
    if (navigator.onLine && getOfflineQueue().length > 0) {
      void handleOnline();
    }
    const unsub = subscribeOfflineQueue(syncCount);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      unsub();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, [router]);

  const handleManualOfflineSync = async () => {
    setSyncingOffline(true);
    try {
      const res = await flushOfflineQueue();
      setOfflineCount(res.remaining);
      if (res.synced > 0) router.refresh();
    } finally {
      setSyncingOffline(false);
    }
  };

  const isAuthRoute = pathname === "/login";
  const currentNav = NAV_ITEMS.find((item) =>
    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
  );
  const isSettingsActive = pathname.startsWith("/settings");

  useEffect(() => {
    let cancelled = false;
    async function checkSession() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (res.ok && !cancelled) {
          const data = await res.json();
          setUser(data.user ?? null);
        }
      } finally {
        if (!cancelled) setAuthChecked(true);
      }
    }
    void checkSession();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/login");
    router.refresh();
  };

  if (isAuthRoute) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row">
      {/* Desktop Floating Glass Rail Sidebar */}
      <aside className="hidden md:flex md:w-[276px] md:flex-col md:fixed md:inset-y-0 md:p-3.5 z-30 print:hidden">
        <div className="glass-panel rounded-[26px] flex-1 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-5 h-[72px] border-b border-[var(--border-subtle)]">
            <Link href="/" className="flex items-center gap-3 group">
              <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-teal-500 via-teal-600 to-sky-600 flex items-center justify-center text-white shadow-md shadow-teal-600/25">
                <WalletCards className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <span className="font-extrabold text-[15px] tracking-tight block leading-none">
                  FinWise AI
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] mt-1 block">
                  Wealth OS
                </span>
              </div>
            </Link>
          </div>

          <nav aria-label="Điều hướng chính" className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm transition-all duration-200 ${
                    active
                      ? "bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-md shadow-teal-600/25 font-semibold"
                      : "text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Account + Local-First Security Trust Indicator + Theme Switch */}
          <div className="p-3.5 border-t border-[var(--border-subtle)] space-y-2.5">
            {authChecked && user ? (
              <div className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-2xl bg-[var(--bg-subtle)]/75 border border-[var(--border-subtle)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-8 w-8 rounded-full bg-gradient-to-br from-teal-500 to-sky-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 shadow-xs">
                    {getInitials(user.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{user.name}</p>
                    <p className="text-[10px] text-[var(--text-muted)] truncate">
                      {user.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Đăng xuất"
                  aria-label="Đăng xuất tài khoản"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors shrink-0"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-2xl bg-blue-600/10 hover:bg-blue-600/16 border border-blue-500/25 text-xs font-semibold text-blue-700 dark:text-blue-300 transition-colors"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đăng nhập / Đổi tài khoản</span>
              </Link>
            )}

            <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-emerald-500/[0.08] border border-emerald-500/20">
              <ShieldCheck
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 leading-tight">
                  Cloud Sync · Neon DB
                </p>
                <p className="text-[10px] text-[var(--text-muted)] truncate">
                  Đồng bộ bảo mật đa thiết bị
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="flex-1 flex items-center justify-between px-3.5 py-2.5 rounded-2xl text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] transition-colors duration-200"
              >
                <span className="flex items-center gap-2">
                  {resolved === "dark" ? (
                    <Moon className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
                  ) : (
                    <Sun className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                  )}
                  <span>{resolved === "dark" ? "Chế độ Tối" : "Chế độ Sáng"}</span>
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">Đổi</span>
              </button>
              {hasPin && (
                <button
                  type="button"
                  onClick={lockNow}
                  title="Khóa ứng dụng bằng PIN"
                  aria-label="Khóa ứng dụng ngay"
                  className="h-10 w-10 inline-flex items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 hover:bg-teal-500/12 text-teal-700 dark:text-teal-300 shrink-0 transition-colors"
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Sleek Translucent Top Bar */}
      <header
        className="md:hidden sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] backdrop-blur-2xl px-4 pb-2.5 flex items-center justify-between gap-2 print:hidden"
        style={{ paddingTop: "max(0.65rem, env(safe-area-inset-top, 0px))" }}
      >
        <Link href="/" className="flex items-center gap-2.5 min-w-0 py-0.5">
          <div className="h-9 w-9 rounded-2xl bg-gradient-to-br from-teal-500 via-teal-600 to-sky-600 flex items-center justify-center text-white shadow-sm shadow-teal-600/25 shrink-0">
            <WalletCards className="h-[18px] w-[18px]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="font-extrabold text-[15px] tracking-tight block leading-tight truncate">
              {pathname === "/" ? "FinWise AI" : currentNav?.shortLabel ?? "FinWise AI"}
            </span>
            <span className="text-[11px] font-medium text-[var(--text-muted)] block leading-tight truncate">
              {user ? `Xin chào, ${user.name}` : "Wealth OS"}
            </span>
          </div>
        </Link>

        {/* Utility cluster: 42-44px rounded pills with >= 8px gap */}
        <div className="flex items-center gap-2 shrink-0">
          {hasPin && (
            <button
              type="button"
              onClick={lockNow}
              aria-label="Khóa ứng dụng bằng mã PIN"
              className="h-10 w-10 inline-flex items-center justify-center rounded-2xl border border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300 active:scale-95 transition-all"
            >
              <Lock className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          )}
          <Link
            href="/settings"
            aria-label="Cài đặt hệ thống"
            aria-current={isSettingsActive ? "page" : undefined}
            className={`h-10 w-10 inline-flex items-center justify-center rounded-2xl border transition-all active:scale-95 ${
              isSettingsActive
                ? "bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-sm border-transparent"
                : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Settings className="h-[18px] w-[18px]" aria-hidden="true" />
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              resolved === "dark"
                ? "Chuyển sang giao diện sáng"
                : "Chuyển sang giao diện tối"
            }
            className="h-10 w-10 inline-flex items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 text-[var(--text-secondary)] active:scale-95 transition-all"
          >
            {resolved === "dark" ? (
              <Moon className="h-[18px] w-[18px] text-blue-400" aria-hidden="true" />
            ) : (
              <Sun className="h-[18px] w-[18px] text-amber-500" aria-hidden="true" />
            )}
          </button>

          {user ? (
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Đăng xuất"
              className="h-10 w-10 inline-flex items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 text-[var(--text-secondary)] hover:text-rose-600 active:scale-95 transition-all"
            >
              <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          ) : (
            <Link
              href="/login"
              aria-label="Đăng nhập"
              className="h-10 w-10 min-[410px]:w-auto min-[410px]:px-3 inline-flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-sm text-xs font-semibold active:scale-95 transition-all"
            >
              <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden min-[410px]:inline">Login</span>
            </Link>
          )}
        </div>
      </header>

      {/* Main Content with Clearance for Floating Mobile Dock */}
      <main
        className="flex-1 md:pl-[276px] md:pb-10 min-w-0 print:pl-0 print:pb-0"
        style={{
          paddingBottom: "calc(6.5rem + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6">
          {(isOffline || offlineCount > 0) && (
            <div
              role="status"
              className="mb-4 flex items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200 print:hidden"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {isOffline
                    ? `Đang ngoại tuyến${offlineCount > 0 ? ` · ${offlineCount} giao dịch chờ đồng bộ` : " — giao dịch mới sẽ được lưu tạm"}`
                    : `${offlineCount} giao dịch ngoại tuyến đang chờ đồng bộ`}
                </span>
              </span>
              {!isOffline && offlineCount > 0 && (
                <button
                  type="button"
                  disabled={syncingOffline}
                  onClick={handleManualOfflineSync}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-600 text-white text-[11px] font-bold shrink-0 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${syncingOffline ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>{syncingOffline ? "Đang gửi..." : "Đồng bộ"}</span>
                </button>
              )}
            </div>
          )}
          {children}
        </div>
      </main>

      {/* Mobile Floating Frosted-Glass Capsule Dock (5 Primary Tabs) */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed inset-x-3 z-30 max-w-md mx-auto rounded-[26px] glass-dock px-1.5 py-1.5 print:hidden"
        style={{
          bottom: "max(0.65rem, env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div className="grid grid-cols-5 gap-1">
          {MOBILE_TAB_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 px-0.5 py-1 rounded-[20px] text-[10px] tracking-tight leading-none transition-all duration-200 active:scale-95 ${
                  active
                    ? "bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-md shadow-teal-600/25 font-bold"
                    : "text-[var(--text-muted)] font-semibold hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon
                  className={`h-[19px] w-[19px] ${active ? "stroke-[2.3]" : "stroke-[1.9]"}`}
                  aria-hidden="true"
                />
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
