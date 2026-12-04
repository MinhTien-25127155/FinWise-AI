"use client";

import React, { useState } from "react";
import { AlertTriangle, ArrowRightLeft } from "lucide-react";
import { ModalDialog } from "./ModalDialog";
import { formatVND, parseVietnameseAmount } from "@/lib/format";
import { isSavingsBucketType } from "@/lib/allocation-engine";
import type { BucketDTO } from "@/types/finance";

interface TransferModalProps {
  open: boolean;
  onClose: () => void;
  buckets: BucketDTO[];
  onTransferred: (
    alerts?: Array<{ severity: string; title: string; message: string }>
  ) => void;
}

function TransferForm({
  buckets,
  onClose,
  onTransferred,
}: {
  buckets: BucketDTO[];
  onClose: () => void;
  onTransferred: TransferModalProps["onTransferred"];
}) {
  const [fromBucketId, setFromBucketId] = useState(buckets[0]?.id ?? "");
  const [toBucketId, setToBucketId] = useState(buckets[1]?.id ?? buckets[0]?.id ?? "");
  const [amountInput, setAmountInput] = useState("");
  const [description, setDescription] = useState("Điều chuyển ngân sách");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fromBucket = buckets.find((b) => b.id === fromBucketId);
  const toBucket = buckets.find((b) => b.id === toBucketId);
  const parsedAmount = parseVietnameseAmount(amountInput) ?? 0;

  const isSavingsBreach =
    fromBucket &&
    toBucket &&
    isSavingsBucketType(fromBucket.bucketType) &&
    !isSavingsBucketType(toBucket.bucketType);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fromBucketId || !toBucketId || fromBucketId === toBucketId) {
      setError("Vui lòng chọn 2 hũ khác nhau.");
      return;
    }
    if (parsedAmount <= 0) {
      setError("Số tiền chuyển phải lớn hơn 0.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/buckets/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromBucketId,
          toBucketId,
          amount: parsedAmount,
          description,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể chuyển tiền giữa các hũ.");
        return;
      }
      onTransferred(data.alerts);
      onClose();
    } catch {
      setError("Lỗi kết nối khi chuyển tiền.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="tf-from" className="block text-xs font-semibold mb-1.5">
            Từ hũ nguồn
          </label>
          <select
            id="tf-from"
            value={fromBucketId}
            onChange={(e) => setFromBucketId(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm"
          >
            {buckets.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} (Còn {formatVND(b.allocatedAmount - b.spentAmount)})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="tf-to" className="block text-xs font-semibold mb-1.5">
            Sang hũ đích
          </label>
          <select
            id="tf-to"
            value={toBucketId}
            onChange={(e) => setToBucketId(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm"
          >
            {buckets.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.percentage}%)
              </option>
            ))}
          </select>
        </div>
      </div>

      {isSavingsBreach && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200"
        >
          <AlertTriangle
            className="h-4 w-4 shrink-0 mt-0.5 text-rose-500"
            aria-hidden="true"
          />
          <div>
            <p className="font-bold">Cảnh báo Xâm phạm Quỹ Tiết kiệm!</p>
            <p className="mt-0.5">
              Bạn đang rút tiền từ hũ <strong>{fromBucket?.name}</strong> sang hũ
              chi tiêu <strong>{toBucket?.name}</strong>. Hành động này sẽ kích
              hoạt cảnh báo Savings Breach.
            </p>
          </div>
        </div>
      )}

      <div>
        <label htmlFor="tf-amount" className="block text-xs font-semibold mb-1.5">
          Số tiền chuyển (VNĐ)
        </label>
        <input
          id="tf-amount"
          type="text"
          enterKeyHint="next"
          placeholder="VD: 500k, 1tr"
          value={amountInput}
          onChange={(e) => setAmountInput(e.target.value)}
          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base sm:text-sm font-semibold tabular-nums"
          required
        />
        <div className="grid grid-cols-4 gap-2 mt-2">
          {["200k", "500k", "1tr", "2tr"].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setAmountInput(preset)}
              className={`min-h-[38px] text-xs px-2 py-1.5 rounded-xl border font-semibold active:scale-95 transition-all ${
                amountInput === preset
                  ? "border-teal-600 bg-teal-600/12 text-teal-700 dark:text-teal-300"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              {preset}
            </button>
          ))}
        </div>
        {parsedAmount > 0 && (
          <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
            Số tiền chuyển: {formatVND(parsedAmount)}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="tf-desc" className="block text-xs font-semibold mb-1.5">
          Lý do chuyển quỹ
        </label>
        <input
          id="tf-desc"
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm"
        />
      </div>

      {error && (
        <p role="alert" className="text-xs text-rose-500 font-medium">
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2.5 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[46px] px-4 py-2 rounded-xl border border-[var(--border-strong)] text-sm font-medium active:scale-[0.98] transition-all"
        >
          Hủy
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-sm text-sm font-semibold active:scale-[0.98] transition-all duration-150 disabled:opacity-60"
        >
          <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
          {submitting ? "Đang chuyển..." : "Chuyển ngay"}
        </button>
      </div>
    </form>
  );
}

export function TransferModal({
  open,
  onClose,
  buckets,
  onTransferred,
}: TransferModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Chuyển tiền giữa các hũ"
      subtitle="Điều chỉnh hạn mức linh hoạt giữa các quỹ trong tháng"
    >
      {open && (
        <TransferForm
          key={buckets.map((b) => b.id).join(",")}
          buckets={buckets}
          onClose={onClose}
          onTransferred={onTransferred}
        />
      )}
    </ModalDialog>
  );
}
