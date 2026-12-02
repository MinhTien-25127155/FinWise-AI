"use client";

import React, { useState } from "react";
import { Camera, Loader2, CheckCircle2, Upload } from "lucide-react";
import { ModalDialog } from "./ModalDialog";
import { formatVND } from "@/lib/format";
import type { BucketDTO, CategoryDTO } from "@/types/finance";

interface ReceiptModalProps {
  open: boolean;
  onClose: () => void;
  categories: CategoryDTO[];
  buckets: BucketDTO[];
  onSaved: (alerts?: Array<{ severity: string; title: string; message: string }>) => void;
}

export function ReceiptModal({
  open,
  onClose,
  categories,
  buckets,
  onSaved,
}: ReceiptModalProps) {
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [mode, setMode] = useState<"GEMINI" | "LOCAL_FALLBACK" | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [draft, setDraft] = useState<{
    amount: number;
    description: string;
    categoryId: string;
    bucketId: string;
    paymentMethod: string;
    date: string;
  } | null>(null);

  const expenseCategories = categories.filter((c) => c.type === "EXPENSE");

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setPreviewUrl(URL.createObjectURL(file));
    setScanning(true);
    setNote(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/ai/receipt", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.item) {
        setMode(data.mode);
        setNote(data.confidenceNote);
        setDraft({
          amount: data.item.amount,
          description: data.item.description,
          categoryId: data.item.categoryId || expenseCategories[0]?.id || "",
          bucketId: data.item.bucketId || buckets[0]?.id || "",
          paymentMethod: data.item.paymentMethod || "BANK_TRANSFER",
          date: data.item.date || new Date().toISOString().slice(0, 10),
        });
      }
    } finally {
      setScanning(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draft,
          type: "EXPENSE",
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setDraft(null);
        setPreviewUrl(null);
        onSaved(data.alerts);
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Quét Hóa Đơn / Biên Lai AI"
      subtitle="Tải ảnh hóa đơn hoặc biên lai chuyển khoản để tự động trích xuất chi tiêu"
    >
      <div className="space-y-4">
        <label
          htmlFor="receipt-upload"
          className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/50 p-6 text-center cursor-pointer hover:border-emerald-500 transition-colors"
        >
          {scanning ? (
            <Loader2 className="h-8 w-8 animate-spin text-emerald-500" aria-hidden="true" />
          ) : (
            <Upload className="h-8 w-8 text-emerald-500" aria-hidden="true" />
          )}
          <span className="text-sm font-semibold">
            {scanning ? "Đang phân tích hóa đơn..." : "Chọn ảnh hóa đơn (.jpg, .png, .webp)"}
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            Hỗ trợ Gemini Vision OCR & chế độ Local Fallback khi chưa có API Key
          </span>
          <input
            id="receipt-upload"
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        {previewUrl && (
          <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] p-2.5 bg-[var(--bg-canvas)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Ảnh hóa đơn tải lên"
              className="h-16 w-16 rounded-lg object-cover border border-[var(--border-subtle)]"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                <span className="text-xs font-semibold">
                  {mode === "GEMINI" ? "Gemini Vision OCR" : "Local Smart Fallback"}
                </span>
              </div>
              {note && <p className="text-xs text-[var(--text-muted)] mt-1">{note}</p>}
            </div>
          </div>
        )}

        {draft && (
          <form onSubmit={handleConfirm} className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="rc-amount" className="block text-xs font-semibold mb-1">
                  Số tiền (VNĐ)
                </label>
                <input
                  id="rc-amount"
                  type="number"
                  min={1000}
                  value={draft.amount}
                  onChange={(e) =>
                    setDraft({ ...draft, amount: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-bold tabular-nums"
                  required
                />
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  {formatVND(draft.amount)}
                </span>
              </div>

              <div>
                <label htmlFor="rc-desc" className="block text-xs font-semibold mb-1">
                  Cửa hàng / Mô tả
                </label>
                <input
                  id="rc-desc"
                  type="text"
                  value={draft.description}
                  onChange={(e) =>
                    setDraft({ ...draft, description: e.target.value })
                  }
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="rc-cat" className="block text-xs font-semibold mb-1">
                  Danh mục
                </label>
                <select
                  id="rc-cat"
                  value={draft.categoryId}
                  onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                >
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="rc-bucket" className="block text-xs font-semibold mb-1">
                  Hũ tài chính
                </label>
                <select
                  id="rc-bucket"
                  value={draft.bucketId}
                  onChange={(e) => setDraft({ ...draft, bucketId: e.target.value })}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                >
                  {buckets.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[var(--border-strong)] text-sm font-medium"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {saving ? "Đang lưu..." : "Xác nhận lưu chi tiêu"}
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalDialog>
  );
}
