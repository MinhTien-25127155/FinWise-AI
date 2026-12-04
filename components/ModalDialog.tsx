"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}

export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "640px",
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };

    // Light-dismiss fallback for Safari where closedby="any" is unsupported
    const hasNativeClosedBy = "closedBy" in HTMLDialogElement.prototype;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("close", handleClose);
    if (!hasNativeClosedBy) {
      dialog.addEventListener("pointerdown", onPointerDown);
      dialog.addEventListener("pointerup", onPointerUp);
    }
    return () => {
      dialog.removeEventListener("close", handleClose);
      if (!hasNativeClosedBy) {
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
      }
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      style={{ maxWidth: `min(94vw, ${maxWidth})` }}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      {/* Mobile Bottom-Sheet Drag Indicator */}
      <div className="sm:hidden flex justify-center pt-2.5 pb-1" aria-hidden="true">
        <span className="h-1.5 w-11 rounded-full bg-[var(--border-strong)]" />
      </div>

      <div className="shrink-0 flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-4 sm:px-5 py-3.5 sm:py-4">
        <div className="min-w-0">
          <h1 id={titleId} className="text-base sm:text-lg font-bold tracking-tight leading-snug">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Đóng"
          className="h-10 w-10 sm:h-9 sm:w-9 shrink-0 inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] active:scale-95 transition-all"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="flex-1 min-h-0 p-4 sm:p-5 overflow-y-auto overscroll-contain">
        {children}
      </div>
    </dialog>
  );
}
