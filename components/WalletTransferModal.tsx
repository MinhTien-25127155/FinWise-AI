// c:/Users/PC/AppForSelf/FinWise-AI/components/WalletTransferModal.tsx
// TypeScript / React Client Component / Next.js / FinWise AI

"use client";

import React, { useState } from "react";
import { ArrowLeftRight, AlertCircle } from "lucide-react";
import { ModalDialog } from "./ModalDialog";
import { formatVND, parseVietnameseAmount } from "@/lib/format";
import type { WalletDTO } from "@/types/finance";

interface WalletTransferModalProps {
  open: boolean;
  onClose: () => void;
  wallets: WalletDTO[];
  onTransferred: () => void;
}

function WalletTransferForm({
  wallets,
  onClose,
  onTransferred,
}: Omit<WalletTransferModalProps, "open">) {
  const [fromWalletId, setFromWalletId] = useState(wallets[0]?.id ?? "");
  const [toWalletId, setToWalletId] = useState(wallets[1]?.id ?? wallets[0]?.id ?? "");
  const [amountInput, setAmountInput] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedAmount = parseVietnameseAmount(amountInput) ?? 0;

  const swapWallets = () => {
    setFromWalletId(toWalletId);
    setToWalletId(fromWalletId);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fromWalletId || !toWalletId || fromWalletId === toWalletId) {
      setError("Vui lòng chọn 2 ví khác nhau.");
      return;
    }
    if (parsedAmount <= 0) {
      setError("Số tiền chuyển phải lớn hơn 0 (VD: 500k, 1tr).");
      return;
    }

    const fromWallet = wallets.find((w) => w.id === fromWalletId);
    const toWallet = wallets.find((w) => w.id === toWalletId);

    setSubmitting(true);
    try {
      const res = await fetch("/api/wallets/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromWalletId,
          toWalletId,
          fromPaymentMethod: fromWallet?.paymentMethod,
          toPaymentMethod: toWallet?.paymentMethod,
          amount: parsedAmount,
          description: description.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Không thể chuyển tiền giữa các ví.");
        return;
      }
      onTransferred();
      onClose();
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2.5 items-end">
        <div>
          <label htmlFor="wt-from" className="block text-xs font-semibold mb-1.5">
            Từ ví nguồn
          </label>
          <select
            id="wt-from"
            name="fromWalletId"
            value={fromWalletId}
            onChange={(e) => setFromWalletId(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-medium"
          >
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({formatVND(w.currentBalance)})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={swapWallets}
          aria-label="Đảo chiều hai ví"
          className="h-11 w-full sm:w-11 inline-flex items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] text-teal-700 dark:text-teal-300 active:scale-95 transition-all"
        >
          <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <div>
          <label htmlFor="wt-to" className="block text-xs font-semibold mb-1.5">
            Sang ví đích
          </label>
          <select
            id="wt-to"
            name="toWalletId"
            value={toWalletId}
            onChange={(e) => setToWalletId(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-medium"
          >
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({formatVND(w.currentBalance)})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor="wt-amount" className="text-xs font-semibold">
            Số tiền chuyển (VNĐ)
          </label>
          {parsedAmount > 0 && (
            <span className="text-xs font-bold text-teal-700 dark:text-teal-300 tabular-nums">
              = {formatVND(parsedAmount)}
            </span>
          )}
        </div>
        <input
          id="wt-amount"
          name="amount"
          type="text"
          enterKeyHint="done"
          autoFocus
          required
          placeholder="VD: 500k, 1tr, 2.5tr"
          value={amountInput}
          onChange={(e) => setAmountInput(e.target.value)}
          className="w-full min-h-[46px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base sm:text-sm font-bold tabular-nums"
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
      </div>

      <div>
        <label htmlFor="wt-desc" className="block text-xs font-semibold mb-1.5">
          Ghi chú (tùy chọn)
        </label>
        <input
          id="wt-desc"
          name="description"
          type="text"
          placeholder="VD: Rút tiền mặt ATM, Nạp MoMo, Thanh toán sao kê thẻ..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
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
          className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-sm text-sm font-semibold active:scale-[0.98] transition-all disabled:opacity-50"
        >
          <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
          <span>{submitting ? "Đang chuyển..." : "Chuyển ví ngay"}</span>
        </button>
      </div>
    </form>
  );
}

export function WalletTransferModal({
  open,
  onClose,
  wallets,
  onTransferred,
}: WalletTransferModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Chuyển Tiền Giữa Các Ví"
      subtitle="Rút tiền mặt, nạp ví điện tử hoặc trả thẻ tín dụng — không làm lệch tổng thu/chi"
    >
      {open && (
        <WalletTransferForm
          key={wallets.map((w) => w.id).join(",")}
          wallets={wallets}
          onClose={onClose}
          onTransferred={onTransferred}
        />
      )}
    </ModalDialog>
  );
}
