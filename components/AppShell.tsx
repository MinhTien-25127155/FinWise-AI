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
} from "lucide-react";
import { useTheme } from "./ThemeProvider";

const NAV_ITEMS = [
  { href: "/", label: "Tổng quan", shortLabel: "Tổng quan", icon: LayoutDashboard },
  { href: "/transactions", label: "Sổ Giao Dịch", shortLabel: "Giao dịch", icon: ReceiptText },
  { href: "/allocation", label: "Phân Bổ Tiền", shortLabel: "Phân bổ", icon: PieChart },
  { href: "/planning", label: "Kế Hoạch & Mục Tiêu", shortLabel: "Kế hoạch", icon: Target },
  { href: "/advisor", label: "Trợ Lý AI", shortLabel: "Trợ lý AI", icon: Bot },
  { href: "/settings", label: "Cài Đặt", shortLabel: "Cài đặt", icon: Settings },
];

interface SessionUserInfo {
  id: string;
  email: string;
  name: string;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolved, toggleTheme } = useTheme();
  const [user, setUser] = useState<SessionUserInfo | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const isAuthRoute = pathname === "/login";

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
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop Floating Glass Sidebar */}
      <aside className="hidden md:flex md:w-[272px] md:flex-col md:fixed md:inset-y-0 md:p-3 z-30">
        <div className="glass-panel rounded-2xl flex-1 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-5 h-[68px] border-b border-[var(--border-subtle)]">
            <Link href="/" className="flex items-center gap-3 group">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-600 via-blue-500 to-emerald-500 flex items-center justify-center text-white shadow-sm">
                <WalletCards className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <div>
                <span className="font-bold text-[15px] tracking-tight block leading-none">
                  FinWise AI
                </span>
                <span className="text-[11px] font-medium text-[var(--text-muted)] mt-1 block">
                  Smart Money OS
                </span>
              </div>
            </Link>
          </div>

          <nav aria-label="Điều hướng chính" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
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
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors duration-200 ${
                    active
                      ? "bg-blue-600 text-white font-semibold shadow-sm"
                      : "text-[var(--text-secondary)] font-medium hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Account + Local-First Security Trust Indicator + Theme Switch */}
          <div className="p-3.5 border-t border-[var(--border-subtle)] space-y-2.5">
            {authChecked && user ? (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-subtle)]/75 border border-[var(--border-subtle)]">
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{user.name}</p>
                  <p className="text-[10px] text-[var(--text-muted)] truncate">
                    {user.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Đăng xuất"
                  aria-label="Đăng xuất tài khoản"
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-blue-600/10 hover:bg-blue-600/16 border border-blue-500/25 text-xs font-semibold text-blue-700 dark:text-blue-300 transition-colors"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đăng nhập / Đổi tài khoản</span>
              </Link>
            )}

            <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-emerald-500/8 border border-emerald-500/20">
              <ShieldCheck
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 leading-tight">
                  Bảo mật Local-First
                </p>
                <p className="text-[10px] text-[var(--text-muted)] truncate">
                  SQLite riêng tư trên thiết bị
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] transition-colors duration-200"
            >
              <span className="flex items-center gap-2">
                {resolved === "dark" ? (
                  <Moon className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                )}
                <span>{resolved === "dark" ? "Giao diện Tối" : "Giao diện Sáng"}</span>
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">Đổi</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Floating Top Header */}
      <header className="md:hidden sticky top-2 z-30 mx-3 mt-2 rounded-2xl glass-panel flex items-center justify-between px-4 h-13">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center text-white">
            <WalletCards className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="font-bold text-sm tracking-tight">FinWise AI</span>
        </Link>
        <div className="flex items-center gap-1.5">
          {user ? (
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Đăng xuất"
              className="p-2 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <Link
              href="/login"
              aria-label="Đăng nhập"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-600 text-white text-[11px] font-semibold"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Login
            </Link>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              resolved === "dark"
                ? "Chuyển sang giao diện sáng"
                : "Chuyển sang giao diện tối"
            }
            className="p-2 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors"
          >
            {resolved === "dark" ? (
              <Moon className="h-4 w-4 text-blue-400" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-[272px] pb-28 md:pb-10 min-w-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
          {children}
        </div>
      </main>

      {/* Mobile Floating Glass Bottom Navigation */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-3 left-3 right-3 z-30 rounded-2xl glass-panel px-1 py-1.5 grid grid-cols-6 gap-0.5"
      >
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
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-0.5 rounded-xl text-[10px] transition-colors duration-200 ${
                active
                  ? "bg-blue-600 text-white font-semibold"
                  : "text-[var(--text-secondary)] font-medium"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="truncate max-w-full">{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
