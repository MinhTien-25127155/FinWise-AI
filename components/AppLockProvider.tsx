// c:/Users/PC/AppForSelf/FinWise-AI/components/AppLockProvider.tsx
// TypeScript / React Client Component / Next.js / FinWise AI — 4-6 Digit PIN App Lock

"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Lock, Delete, ShieldCheck } from "lucide-react";

interface AppLockContextValue {
  hasPin: boolean;
  locked: boolean;
  lockNow: () => void;
  refreshPinStatus: () => Promise<void>;
}

const AppLockContext = createContext<AppLockContextValue>({
  hasPin: false,
  locked: false,
  lockNow: () => {},
  refreshPinStatus: async () => {},
});

const IDLE_LOCK_MS = 5 * 60 * 1000; // Auto-lock after 5 minutes idle

export function useAppLock() {
  return useContext(AppLockContext);
}

export function AppLockProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [hasPin, setHasPin] = useState(false);
  const [pinLength, setPinLength] = useState(4);
  const [locked, setLocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAuthPage = pathname === "/login";

  const refreshPinStatus = useCallback(async () => {
    if (isAuthPage) return;
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      const enabled = Boolean(json?.profile?.hasAppPin);
      const len = Math.min(6, Math.max(4, Number(json?.profile?.appPinLength) || 4));
      setHasPin(enabled);
      setPinLength(len);
      if (enabled) {
        const storedLock = localStorage.getItem("finwise_locked") === "1";
        const lastActive = Number(localStorage.getItem("finwise_last_active") || 0);
        if (storedLock || (lastActive > 0 && Date.now() - lastActive > IDLE_LOCK_MS)) {
          setLocked(true);
        }
      } else {
        setLocked(false);
        localStorage.removeItem("finwise_locked");
      }
    } catch {
      // ignore offline check
    }
  }, [isAuthPage]);

  useEffect(() => {
    if (isAuthPage) return;
    let cancelled = false;
    async function loadPin() {
      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const json = await res.json();
        if (cancelled) return;
        const enabled = Boolean(json?.profile?.hasAppPin);
        const len = Math.min(6, Math.max(4, Number(json?.profile?.appPinLength) || 4));
        setHasPin(enabled);
        setPinLength(len);
        if (enabled) {
          const storedLock = localStorage.getItem("finwise_locked") === "1";
          const lastActive = Number(localStorage.getItem("finwise_last_active") || 0);
          if (storedLock || (lastActive > 0 && Date.now() - lastActive > IDLE_LOCK_MS)) {
            setLocked(true);
          }
        } else {
          setLocked(false);
          localStorage.removeItem("finwise_locked");
        }
      } catch {
        // ignore offline check
      }
    }
    void loadPin();
    return () => {
      cancelled = true;
    };
  }, [isAuthPage]);

  useEffect(() => {
    if (!hasPin || isAuthPage) return;
    const touch = () => {
      try {
        localStorage.setItem("finwise_last_active", String(Date.now()));
      } catch {
        // ignore
      }
    };
    touch();
    const onVis = () => {
      if (document.visibilityState === "visible") {
        const last = Number(localStorage.getItem("finwise_last_active") || 0);
        if (last > 0 && Date.now() - last > IDLE_LOCK_MS) {
          setLocked(true);
          localStorage.setItem("finwise_locked", "1");
        }
      } else {
        touch();
      }
    };
    window.addEventListener("pointerdown", touch, { passive: true });
    window.addEventListener("keydown", touch, { passive: true });
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [hasPin, isAuthPage]);

  const lockNow = useCallback(() => {
    if (!hasPin) return;
    setPinInput("");
    setError(null);
    setLocked(true);
    try {
      localStorage.setItem("finwise_locked", "1");
    } catch {
      // ignore
    }
  }, [hasPin]);

  const submitPin = useCallback(async (pin: string) => {
    if (pin.length < 4) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verifyPin", pin }),
      });
      if (res.ok) {
        setLocked(false);
        setPinInput("");
        try {
          localStorage.setItem("finwise_locked", "0");
          localStorage.setItem("finwise_last_active", String(Date.now()));
        } catch {
          // ignore
        }
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data?.error || "Mã PIN không đúng, thử lại nhé.");
        setPinInput("");
      }
    } catch {
      setError("Không kiểm tra được PIN lúc này.");
    } finally {
      setVerifying(false);
    }
  }, []);

  const pressDigit = (d: string) => {
    if (verifying || pinInput.length >= pinLength) return;
    const next = pinInput + d;
    setPinInput(next);
    setError(null);
    if (next.length === pinLength) {
      void submitPin(next);
    }
  };

  return (
    <AppLockContext.Provider value={{ hasPin, locked, lockNow, refreshPinStatus }}>
      {children}

      {locked && hasPin && !isAuthPage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mở khóa FinWise AI bằng mã PIN"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-6 bg-[var(--bg-canvas)]/95 backdrop-blur-2xl"
        >
          <div className="w-full max-w-xs space-y-6 text-center">
            <div className="space-y-2">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-teal-500 to-sky-600 text-white shadow-xl shadow-teal-600/30 flex items-center justify-center">
                <Lock className="h-7 w-7" aria-hidden="true" />
              </div>
              <h1 className="text-xl font-extrabold tracking-tight">FinWise AI đang khóa</h1>
              <p className="text-xs text-[var(--text-muted)]">
                Nhập mã PIN để xem số dư &amp; sổ giao dịch
              </p>
            </div>

            {/* PIN Dots */}
            <div className="flex items-center justify-center gap-3 py-1">
              {Array.from({ length: pinLength }, (_, idx) => idx).map((idx) => (
                <span
                  key={idx}
                  className={`h-3.5 w-3.5 rounded-full border-2 transition-all ${
                    pinInput.length > idx
                      ? "bg-teal-600 border-teal-600 scale-110"
                      : "border-[var(--border-strong)] bg-transparent"
                  }`}
                />
              ))}
            </div>

            {error && (
              <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}

            {/* Mobile-First Thumb Numpad */}
            <div className="grid grid-cols-3 gap-3">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={verifying}
                  onClick={() => pressDigit(digit)}
                  className="h-15 rounded-2xl surface-card text-xl font-bold tabular-nums active:scale-95 transition-transform"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                disabled={verifying || pinInput.length < 4}
                onClick={() => submitPin(pinInput)}
                className="h-15 rounded-2xl bg-teal-500/12 text-teal-700 dark:text-teal-300 text-xs font-bold active:scale-95 transition-transform disabled:opacity-40"
              >
                OK
              </button>
              <button
                type="button"
                disabled={verifying}
                onClick={() => pressDigit("0")}
                className="h-15 rounded-2xl surface-card text-xl font-bold tabular-nums active:scale-95 transition-transform"
              >
                0
              </button>
              <button
                type="button"
                disabled={verifying || pinInput.length === 0}
                onClick={() => setPinInput((p) => p.slice(0, -1))}
                aria-label="Xóa một số"
                className="h-15 rounded-2xl surface-card flex items-center justify-center text-[var(--text-secondary)] active:scale-95 transition-transform disabled:opacity-40"
              >
                <Delete className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p className="inline-flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
              <span>Mã PIN được băm an toàn bằng Scrypt</span>
            </p>
          </div>
        </div>
      )}
    </AppLockContext.Provider>
  );
}
