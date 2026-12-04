"use client";

import React, { useEffect, useState } from "react";
import { Camera, Loader2, CheckCircle2, Upload, FileText } from "lucide-react";
import { ModalDialog } from "./ModalDialog";
import { formatVND } from "@/lib/format";
import type { BucketDTO, CategoryDTO } from "@/types/finance";

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function compressReceiptImage(file: File): Promise<{
  file: File;
  compressedLabel: string | null;
}> {
  if (!file.type.startsWith("image/")) {
    return { file, compressedLabel: null };
  }
  const MAX_DIM = 1400;
  try {
    const imgUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image decode failed"));
      el.src = imgUrl;
    });
    URL.revokeObjectURL(imgUrl);

    const scale = Math.min(1, MAX_DIM / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { file, compressedLabel: null };

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82)
    );
    if (!blob) return { file, compressedLabel: null };

    // Only keep compressed version if it actually reduces size or image exceeded MAX_DIM
    if (blob.size >= file.size && scale === 1) {
      return { file, compressedLabel: null };
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "hoa-don";
    const optimized = new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
    return {
      file: optimized,
      compressedLabel: `Đã tối ưu ảnh ${formatFileSize(file.size)} → ${formatFileSize(optimized.size)}`,
    };
  } catch {
    return { file, compressedLabel: null };
  }
}

interface ReceiptModalProps {
  open: boolean;
  onClose: () => void;
  categories: CategoryDTO[];
  buckets: BucketDTO[];
  onSaved: (
    alerts?: Array<{ severity: string; title: string; message: string }>
  ) => void;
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
  const [compressInfo, setCompressInfo] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ocrText, setOcrText] = useState<string | null>(null);
  const [mode, setMode] = useState<"GEMINI" | "LOCAL_OCR" | "LOCAL_FALLBACK" | null>(
    null
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);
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
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(rawFile));
    setScanning(true);
    setNote(null);
    setCompressInfo(null);
    setErrorMsg(null);
    setOcrText(null);

    try {
      const { file: uploadFile, compressedLabel } = await compressReceiptImage(rawFile);
      setCompressInfo(compressedLabel);

      const formData = new FormData();
      formData.append("file", uploadFile);

      const res = await fetch("/api/ai/receipt", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.item) {
        setMode(data.mode);
        setNote(data.confidenceNote);
        setOcrText(data.ocrText || null);
        setDraft({
          amount: data.item.amount,
          description: data.item.description,
          categoryId: data.item.categoryId || expenseCategories[0]?.id || "",
          bucketId: data.item.bucketId || buckets[0]?.id || "",
          paymentMethod: data.item.paymentMethod || "CASH",
          date: data.item.date || new Date().toISOString().slice(0, 10),
        });
      } else {
        setErrorMsg(
          data.error || "Không thể đọc ảnh hóa đơn lúc này. Vui lòng thử ảnh rõ nét hơn."
        );
      }
    } catch {
      setErrorMsg("Lỗi kết nối khi tải ảnh hóa đơn. Vui lòng thử lại.");
    } finally {
      setScanning(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || draft.amount <= 0) return;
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
        setOcrText(null);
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
      title="Quét Hóa Đơn / Biên Lai AI & OCR"
      subtitle="Hỗ trợ đọc trực tiếp hóa đơn Tiếng Việt bằng Gemini Vision hoặc Tesseract OCR cục bộ"
    >
      <div className="space-y-4">
        <div className="rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/50 p-4 sm:p-5 text-center space-y-3">
          <div className="flex flex-col items-center gap-1.5">
            {scanning ? (
              <Loader2 className="h-8 w-8 animate-spin text-teal-600" aria-hidden="true" />
            ) : (
              <Camera className="h-8 w-8 text-teal-600 dark:text-teal-400" aria-hidden="true" />
            )}
            <span className="text-sm font-semibold">
              {scanning
                ? "Đang nén & nhận diện chữ trên hóa đơn..."
                : "Chụp trực tiếp hoặc chọn ảnh hóa đơn"}
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              Tự tối ưu dung lượng ảnh, đọc dòng Tổng cộng &amp; phân loại danh mục
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <label
              htmlFor="receipt-camera"
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-sm text-xs sm:text-sm font-semibold cursor-pointer active:scale-95 transition-all"
            >
              <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Chụp ảnh</span>
              <input
                id="receipt-camera"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <label
              htmlFor="receipt-upload"
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-xs sm:text-sm font-semibold cursor-pointer active:scale-95 transition-all"
            >
              <Upload className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
              <span>Thư viện ảnh</span>
              <input
                id="receipt-upload"
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        {previewUrl && (
          <div className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] p-3 bg-[var(--bg-canvas)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Ảnh hóa đơn tải lên"
              className="h-20 w-20 rounded-lg object-cover border border-[var(--border-subtle)] shrink-0"
            />
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                <span className="text-xs font-bold">
                  {mode === "GEMINI"
                    ? "Gemini 2.5 Flash Vision"
                    : mode === "LOCAL_OCR"
                      ? "Tesseract Local OCR (Tiếng Việt)"
                      : "Chế độ nhập thủ công"}
                </span>
              </div>
              {compressInfo && (
                <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                  {compressInfo}
                </p>
              )}
              {errorMsg && (
                <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {errorMsg}
                </p>
              )}
              {note && <p className="text-xs text-[var(--text-secondary)]">{note}</p>}
              {ocrText && (
                <details className="text-[11px] text-[var(--text-muted)]">
                  <summary className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400">
                    <FileText className="h-3 w-3" aria-hidden="true" />
                    Xem văn bản OCR đã quét
                  </summary>
                  <pre className="mt-1.5 max-h-28 overflow-auto rounded-lg bg-[var(--bg-subtle)] p-2 text-[10px] whitespace-pre-wrap font-mono">
                    {ocrText}
                  </pre>
                </details>
              )}
            </div>
          </div>
        )}

        {draft && !scanning && (
          <form onSubmit={handleConfirm} className="space-y-3 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatVND(draft.amount)}
                </span>
              </div>

              <div>
                <label htmlFor="rc-date" className="block text-xs font-semibold mb-1">
                  Ngày hóa đơn
                </label>
                <input
                  id="rc-date"
                  type="date"
                  value={draft.date}
                  onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                />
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

            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] px-4 py-2 rounded-xl border border-[var(--border-strong)] text-sm font-medium active:scale-[0.98] transition-all"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold active:scale-[0.98] transition-all"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {saving ? "Đang lưu..." : "Lưu chi tiêu"}
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalDialog>
  );
}
