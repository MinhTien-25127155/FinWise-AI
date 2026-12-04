"use client";

import React, { useEffect, useId, useRef, useState } from "react";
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
  const touchStartYRef = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);
  const [draggingSheet, setDraggingSheet] = useState(false);

  const handleSheetTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0].clientY;
    setDraggingSheet(true);
  };

  const handleSheetTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const dy = e.touches[0].clientY - touchStartYRef.current;
    if (dy > 0) {
      setDragY(Math.min(dy, 260));
    }
  };

  const handleSheetTouchEnd = () => {
    const shouldClose = dragY >= 90;
    touchStartYRef.current = null;
    setDraggingSheet(false);
    setDragY(0);
    if (shouldClose) {
      dialogRef.current?.close();
    }
  };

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
      style={{
        maxWidth: `min(94vw, ${maxWidth})`,
        transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
        transition: draggingSheet ? "none" : undefined,
      }}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      {/* Mobile Bottom-Sheet Swipe-Down Handle & Header */}
      <div
        onTouchStart={handleSheetTouchStart}
        onTouchMove={handleSheetTouchMove}
        onTouchEnd={handleSheetTouchEnd}
        className="shrink-0 bg-[var(--bg-surface-solid)] border-b border-[var(--border-subtle)] select-none"
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1" aria-hidden="true">
          <span className="h-1.5 w-11 rounded-full bg-[var(--border-strong)]" />
        </div>

        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3 sm:py-4">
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
      </div>
      <div className="flex-1 min-h-0 p-4 sm:p-5 overflow-y-auto overscroll-contain">
        {children}
      </div>
    </dialog>
  );
}
