// c:/Users/PC/AppForSelf/FinWise-AI/components/QuickTemplateModal.tsx
// TypeScript / React Client Component / Next.js / FinWise AI

"use client";

import React, { useState } from "react";
import { Plus, Trash2, Sparkles } from "lucide-react";
import { ModalDialog } from "./ModalDialog";
import { IconBadge } from "./IconBadge";
import { formatCompactVND, parseVietnameseAmount } from "@/lib/format";
import type { CategoryDTO, QuickTemplateDTO } from "@/types/finance";

interface QuickTemplateModalProps {
  open: boolean;
  onClose: () => void;
  templates: QuickTemplateDTO[];
  categories: CategoryDTO[];
  onUpdated: () => void;
}

export function QuickTemplateModal({
  open,
  onClose,
  templates,
  categories,
  onUpdated,
}: QuickTemplateModalProps) {
  const expenseCategories = categories.filter((c) => c.type === "EXPENSE");
  const [name, setName] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [categoryId, setCategoryId] = useState(expenseCategories[0]?.id ?? "");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseVietnameseAmount(amountInput) ?? 0;
    if (!name.trim() || amount <= 0) return;
    setSaving(true);
    try {
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          amount,
          type: "EXPENSE",
          categoryId: categoryId || expenseCategories[0]?.id || null,
          paymentMethod,
        }),
      });
      if (res.ok) {
        setName("");
        setAmountInput("");
        onUpdated();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/templates?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) onUpdated();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Quản lý Mẫu Ghi Nhanh 1 Chạm"
      subtitle="Ghim các khoản chi tiêu lặp lại hằng ngày để chạm 1 phát lưu ngay trên Dashboard"
    >
      <div className="space-y-4">
        <form onSubmit={handleAdd} className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="qt-name" className="block text-xs font-semibold mb-1">
                Tên khoản mẫu
              </label>
              <input
                id="qt-name"
                name="templateName"
                type="text"
                required
                placeholder="VD: Trà sữa, Bún bò, Gym..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="qt-amount" className="block text-xs font-semibold mb-1">
                Số tiền (VD: 45k, 100k)
              </label>
              <input
                id="qt-amount"
                name="templateAmount"
                type="text"
                required
                placeholder="45k"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm font-bold tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="qt-cat" className="block text-xs font-semibold mb-1">
                Danh mục
              </label>
              <select
                id="qt-cat"
                name="templateCategory"
                value={categoryId || expenseCategories[0]?.id || ""}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm"
              >
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="qt-pm" className="block text-xs font-semibold mb-1">
                Ví thanh toán
              </label>
              <select
                id="qt-pm"
                name="templatePayment"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm"
              >
                <option value="CASH">Tiền mặt</option>
                <option value="BANK_TRANSFER">Ngân hàng</option>
                <option value="E_WALLET">Ví điện tử</option>
                <option value="CREDIT_CARD">Thẻ tín dụng</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 text-white text-xs sm:text-sm font-semibold active:scale-[0.98] transition-all disabled:opacity-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? "Đang thêm..." : "Thêm nút ghi nhanh"}</span>
          </button>
        </form>

        <div className="space-y-2">
          <p className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
            Danh sách mẫu hiện có ({templates.length})
          </p>
          {templates.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-3 text-center">
              Chưa có mẫu nào.
            </p>
          ) : (
            <div className="space-y-2">
              {templates.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <IconBadge
                      name={t.icon || "Sparkles"}
                      color={t.color || "#0D9488"}
                      size={15}
                      className="h-8 w-8 rounded-xl shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{t.name}</p>
                      <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                        -{formatCompactVND(t.amount)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(t.id)}
                    aria-label={`Xóa mẫu ${t.name}`}
                    className="h-9 w-9 inline-flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Sparkles className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
            Chạm nút mẫu ngoài Dashboard để lưu trong 1 giây
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[var(--border-strong)] text-xs font-semibold"
          >
            Xong
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
