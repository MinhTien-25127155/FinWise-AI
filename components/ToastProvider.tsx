"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useState,
} from "react";
import { AlertOctagon, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: "success" | "info" | "warning" | "danger";
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
}

const ToastContext = createContext<ToastContextValue>({
  pushToast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev.slice(-3), { ...toast, id }]);
      setTimeout(() => {
        dismiss(id);
      }, 6500);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      {/* Mobile: anchored below top header so it never blocks bottom nav / thumb zone. Desktop: bottom-right */}
      <div
        role="region"
        aria-label="Thông báo"
        aria-live="polite"
        className="fixed top-[calc(env(safe-area-inset-top,0px)+4.25rem)] inset-x-3 md:top-auto md:inset-x-auto md:bottom-6 md:right-6 z-50 flex flex-col gap-2.5 md:max-w-sm md:w-[calc(100vw-2rem)] pointer-events-none"
      >
        {items.map((item) => {
          const tone = item.tone ?? "info";
          const toneStyles = {
            success:
              "border-emerald-500/45 border-l-emerald-500 text-[var(--text-primary)]",
            info:
              "border-[var(--border-strong)] border-l-blue-600 text-[var(--text-primary)]",
            warning:
              "border-amber-500/50 border-l-amber-500 text-[var(--text-primary)]",
            danger:
              "border-rose-500/55 border-l-rose-500 text-[var(--text-primary)]",
          }[tone];

          const iconColor = {
            success: "text-emerald-600 dark:text-emerald-400",
            info: "text-blue-600 dark:text-blue-400",
            warning: "text-amber-600 dark:text-amber-400",
            danger: "text-rose-600 dark:text-rose-400",
          }[tone];

          const Icon = {
            success: CheckCircle2,
            info: Info,
            warning: AlertTriangle,
            danger: AlertOctagon,
          }[tone];

          return (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border border-l-4 bg-[var(--bg-surface-solid)] p-3.5 shadow-xl ${toneStyles}`}
            >
              <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${iconColor}`} aria-hidden="true" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold leading-snug">{item.title}</p>
                {item.description && (
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                    {item.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Đóng thông báo"
                className="h-8 w-8 -mr-1 -mt-1 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
