"use client";

import React, { useMemo, useState } from "react";
import { ModalDialog } from "./ModalDialog";
import { IconBadge } from "./IconBadge";
import { formatCompactVND, formatVND, parseVietnameseAmount } from "@/lib/format";
import { calculateAllocation } from "@/lib/allocation-engine";
import { enqueueOfflineTransaction } from "@/lib/offline-queue";
import type {
  AllocationMethodDTO,
  BucketDTO,
  CategoryDTO,
  TransactionDTO,
  WalletDTO,
} from "@/types/finance";
import {
  Sparkles,
  Check,
  AlertCircle,
  Landmark,
  Banknote,
  Smartphone,
  CreditCard,
  Hash,
  Users,
} from "lucide-react";

const SUGGESTED_TAGS = ["dalat", "annhom", "congtac", "tet", "dulich"];

const PAYMENT_OPTIONS = [
  { value: "BANK_TRANSFER", label: "Chuyển khoản", short: "Ngân hàng", Icon: Landmark },
  { value: "CASH", label: "Tiền mặt", short: "Tiền mặt", Icon: Banknote },
  { value: "E_WALLET", label: "Ví điện tử", short: "Ví ĐT", Icon: Smartphone },
  { value: "CREDIT_CARD", label: "Thẻ tín dụng", short: "Thẻ TD", Icon: CreditCard },
] as const;

function getOffsetDateString(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (
    alerts?: Array<{ severity: string; title: string; message: string }>
  ) => void;
  categories: CategoryDTO[];
  activeMethod: AllocationMethodDTO | null;
  wallets?: WalletDTO[];
  editTx?: TransactionDTO | null;
  defaultType?: "INCOME" | "EXPENSE";
}

function TransactionForm({
  onClose,
  onSaved,
  categories,
  activeMethod,
  wallets,
  editTx,
  defaultType,
}: Omit<TransactionModalProps, "open"> & { defaultType: "INCOME" | "EXPENSE" }) {
  const buckets: BucketDTO[] = useMemo(
    () => activeMethod?.buckets ?? [],
    [activeMethod]
  );

  const initialType: "INCOME" | "EXPENSE" = editTx
    ? editTx.type === "INCOME"
      ? "INCOME"
      : "EXPENSE"
    : defaultType;
  const initialFirstCat = categories.find((c) => c.type === initialType);

  const [type, setType] = useState<"INCOME" | "EXPENSE">(initialType);
  const [amountInput, setAmountInput] = useState(
    editTx ? String(Math.round(editTx.amount)) : ""
  );
  const [description, setDescription] = useState(editTx?.description ?? "");
  const [categoryId, setCategoryId] = useState(
    editTx ? (editTx.categoryId ?? "") : (initialFirstCat?.id ?? "")
  );
  const [bucketId, setBucketId] = useState(
    editTx
      ? (editTx.bucketId ?? "")
      : (initialFirstCat?.defaultBucketId ?? buckets[0]?.id ?? "")
  );
  const [paymentMethod, setPaymentMethod] = useState(
    editTx?.paymentMethod || wallets?.[0]?.paymentMethod || "BANK_TRANSFER"
  );
  const [walletId, setWalletId] = useState(
    editTx?.walletId ||
      wallets?.find((w) => w.paymentMethod === (editTx?.paymentMethod || "BANK_TRANSFER"))
        ?.id ||
      wallets?.[0]?.id ||
      ""
  );
  const [date, setDate] = useState(() =>
    editTx
      ? new Date(editTx.date).toISOString().slice(0, 10)
      : getOffsetDateString(0)
  );
  const todayStr = useMemo(() => getOffsetDateString(0), []);
  const yesterdayStr = useMemo(() => getOffsetDateString(-1), []);
  const [note, setNote] = useState(editTx?.note ?? "");
  const [tagsInput, setTagsInput] = useState(editTx?.tags ?? "");
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [splitPeople, setSplitPeople] = useState(2);
  const [splitCounterparty, setSplitCounterparty] = useState("");
  const [autoAllocate, setAutoAllocate] = useState(
    editTx ? editTx.isAllocated : true
  );
  const [customPercentages, setCustomPercentages] = useState<
    Record<string, number>
  >(() => {
    const defaults: Record<string, number> = {};
    for (const b of buckets) defaults[b.id] = b.percentage;
    return defaults;
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  const handleTypeChange = (nextType: "INCOME" | "EXPENSE") => {
    setType(nextType);
    const firstCat = categories.find((c) => c.type === nextType);
    setCategoryId(firstCat?.id ?? "");
    if (nextType === "EXPENSE") {
      setBucketId(firstCat?.defaultBucketId ?? buckets[0]?.id ?? "");
    }
  };

  const handleCategoryChange = (nextCatId: string) => {
    setCategoryId(nextCatId);
    if (type === "EXPENSE") {
      const cat = categories.find((c) => c.id === nextCatId);
      if (
        cat?.defaultBucketId &&
        buckets.some((b) => b.id === cat.defaultBucketId)
      ) {
        setBucketId(cat.defaultBucketId);
      }
    }
  };

  const parsedAmount = useMemo(() => {
    return parseVietnameseAmount(amountInput) ?? 0;
  }, [amountInput]);

  const splitMyShare = useMemo(() => {
    if (!splitEnabled || type !== "EXPENSE" || editTx || parsedAmount <= 0) {
      return parsedAmount;
    }
    return Math.round(parsedAmount / Math.max(2, splitPeople));
  }, [splitEnabled, type, editTx, parsedAmount, splitPeople]);

  const splitOwedAmount = Math.max(0, parsedAmount - splitMyShare);

  const toggleSuggestedTag = (tag: string) => {
    const current = tagsInput
      .split(/[,\s]+/)
      .map((t) => t.trim().replace(/^#+/, "").toLowerCase())
      .filter(Boolean);
    if (current.includes(tag)) {
      setTagsInput(current.filter((t) => t !== tag).join(", "));
    } else {
      setTagsInput([...current, tag].join(", "));
    }
  };

  const percentageTotal = useMemo(() => {
    return (
      Math.round(
        buckets.reduce(
          (sum, b) => sum + (customPercentages[b.id] ?? b.percentage),
          0
        ) * 10
      ) / 10
    );
  }, [buckets, customPercentages]);

  const allocationPreview = useMemo(() => {
    if (type !== "INCOME" || parsedAmount <= 0 || buckets.length === 0) return [];
    const adjustedBuckets = buckets.map((b) => ({
      ...b,
      percentage: customPercentages[b.id] ?? b.percentage,
    }));
    return calculateAllocation(parsedAmount, adjustedBuckets);
  }, [type, parsedAmount, buckets, customPercentages]);

  const resetPercentages = () => {
    const defaults: Record<string, number> = {};
    for (const b of buckets) defaults[b.id] = b.percentage;
    setCustomPercentages(defaults);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (parsedAmount <= 0) {
      setError("Vui lòng nhập số tiền hợp lệ (VD: 50k, 1.5tr, 10000000).");
      return;
    }

    if (
      type === "INCOME" &&
      !editTx &&
      autoAllocate &&
      Math.abs(percentageTotal - 100) > 0.1
    ) {
      setError(
        `Tổng tỷ lệ phân bổ đang là ${percentageTotal}%, vui lòng chỉnh đúng 100%.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const effectiveAmount =
        splitEnabled && type === "EXPENSE" && !editTx ? splitMyShare : parsedAmount;

      const payload: Record<string, unknown> = {
        amount: effectiveAmount,
        type,
        description:
          description.trim() ||
          (type === "INCOME" ? "Thu nhập mới" : "Chi tiêu mới"),
        categoryId: categoryId || null,
        bucketId: type === "EXPENSE" ? bucketId || null : null,
        paymentMethod,
        walletId: walletId || null,
        date,
        note: note.trim() || null,
        tags: tagsInput.trim() || null,
        autoAllocate: type === "INCOME" ? autoAllocate : false,
      };

      if (splitEnabled && type === "EXPENSE" && !editTx && splitOwedAmount > 0) {
        payload.splitBill = {
          totalPeople: splitPeople,
          owedAmount: splitOwedAmount,
          counterparty: splitCounterparty.trim() || undefined,
        };
      }

      if (type === "INCOME" && autoAllocate && !editTx) {
        payload.allocations = allocationPreview.map((a) => ({
          bucketId: a.bucketId,
          percentage: a.percentage,
          amount: a.amount,
        }));
      }

      const url = editTx
        ? `/api/transactions/${editTx.id}`
        : "/api/transactions";
      const method = editTx ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể lưu giao dịch.");
        return;
      }

      onSaved(data.alerts);
      onClose();
    } catch {
      if (!editTx) {
        enqueueOfflineTransaction({
          amount:
            splitEnabled && type === "EXPENSE" ? splitMyShare : parsedAmount,
          type,
          description:
            description.trim() ||
            (type === "INCOME" ? "Thu nhập mới" : "Chi tiêu mới"),
          categoryId: categoryId || null,
          bucketId: type === "EXPENSE" ? bucketId || null : null,
          paymentMethod,
          walletId: walletId || null,
          date,
          note: note.trim() || null,
          tags: tagsInput.trim() || null,
          autoAllocate: type === "INCOME" ? autoAllocate : false,
        });
        onSaved();
        onClose();
        return;
      }
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => handleTypeChange("EXPENSE")}
          className={`min-h-[44px] py-2 px-3 rounded-lg text-sm font-semibold active:scale-[0.98] transition-all ${
            type === "EXPENSE"
              ? "bg-rose-600 text-white shadow-sm"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Chi tiêu
        </button>
        <button
          type="button"
          onClick={() => handleTypeChange("INCOME")}
          className={`min-h-[44px] py-2 px-3 rounded-lg text-sm font-semibold active:scale-[0.98] transition-all ${
            type === "INCOME"
              ? "bg-emerald-600 text-white shadow-sm"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Thu nhập
        </button>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor="tx-amount" className="text-sm font-medium">
            Số tiền (VNĐ) <span className="text-rose-500">*</span>
          </label>
          {parsedAmount > 0 && (
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
              = {formatVND(parsedAmount)}
            </span>
          )}
        </div>
        <input
          id="tx-amount"
          name="amount"
          type="text"
          enterKeyHint="next"
          autoComplete="off"
          required
          autoFocus
          placeholder="VD: 50k, 1.5tr, 10000000"
          value={amountInput}
          onChange={(e) => setAmountInput(e.target.value)}
          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base font-bold tabular-nums focus:outline-2 focus:outline-teal-600"
        />
        <div className="grid grid-cols-4 gap-2 mt-2">
          {(type === "INCOME"
            ? ["3tr", "10tr", "15tr", "25tr"]
            : ["50k", "150k", "500k", "1.5tr"]
          ).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setAmountInput(preset)}
              className={`min-h-[38px] text-xs px-2 py-1.5 rounded-xl border font-semibold active:scale-95 transition-all ${
                amountInput === preset
                  ? "border-blue-600 bg-blue-600/12 text-blue-700 dark:text-blue-300"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label htmlFor="tx-desc" className="block text-sm font-medium mb-1">
            Mô tả giao dịch
          </label>
          <input
            id="tx-desc"
            name="description"
            type="text"
            enterKeyHint="done"
            placeholder={
              type === "INCOME"
                ? "VD: Lương tháng, Thưởng dự án..."
                : "VD: Ăn trưa, Đổ xăng, Mua sắm..."
            }
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm focus:outline-2 focus:outline-teal-600"
          />
        </div>
        <div>
          <div className="flex items-center justify-between gap-1 mb-1">
            <label htmlFor="tx-date" className="text-sm font-medium">
              Ngày
            </label>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDate(todayStr)}
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-colors ${
                  date === todayStr
                    ? "bg-teal-600 text-white"
                    : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => setDate(yesterdayStr)}
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold transition-colors ${
                  date === yesterdayStr
                    ? "bg-teal-600 text-white"
                    : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                Hôm qua
              </button>
            </div>
          </div>
          <input
            id="tx-date"
            name="date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm focus:outline-2 focus:outline-teal-600"
          />
        </div>
      </div>

      {/* 1-Tap Visual Category Strip */}
      <div className="space-y-2">
        <span className="block text-sm font-medium">Danh mục</span>
        <div
          role="radiogroup"
          aria-label="Chọn danh mục giao dịch"
          className="flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 sm:flex-wrap sm:overflow-visible"
        >
          {filteredCategories.map((c) => {
            const active = categoryId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleCategoryChange(c.id)}
                className={`shrink-0 min-h-[42px] inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl border text-xs font-semibold active:scale-95 transition-all ${
                  active
                    ? "border-teal-600 bg-teal-500/12 text-teal-800 dark:text-teal-200 ring-1 ring-teal-500/40"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <IconBadge
                  name={c.icon}
                  color={c.color}
                  size={14}
                  className="h-6 w-6 rounded-lg"
                />
                <span>{c.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1-Tap Wallet / Payment Method Selector */}
      <div className="space-y-2">
        <span className="block text-sm font-medium">Ví / Phương thức thanh toán</span>
        {wallets && wallets.length > 0 ? (
          <div
            role="radiogroup"
            aria-label="Chọn ví thanh toán"
            className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2"
          >
            {wallets.map((w) => {
              const active = walletId ? walletId === w.id : paymentMethod === w.paymentMethod;
              return (
                <button
                  key={w.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setWalletId(w.id);
                    setPaymentMethod(w.paymentMethod);
                  }}
                  className={`min-h-[46px] flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold active:scale-95 transition-all ${
                    active
                      ? "border-teal-600 bg-teal-500/12 text-teal-800 dark:text-teal-200 ring-1 ring-teal-500/35"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <IconBadge name={w.icon} color={w.color} size={13} className="h-5 w-5 rounded-md shrink-0" />
                  <span className="truncate">{w.name}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div
            role="radiogroup"
            aria-label="Chọn phương thức thanh toán"
            className="grid grid-cols-4 gap-1.5 sm:gap-2"
          >
            {PAYMENT_OPTIONS.map(({ value, label, short, Icon }) => {
              const active = paymentMethod === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={label}
                  onClick={() => setPaymentMethod(value)}
                  className={`min-h-[50px] sm:min-h-[44px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1.5 py-2 rounded-xl border text-[11px] sm:text-xs font-semibold active:scale-95 transition-all ${
                    active
                      ? "border-teal-600 bg-teal-500/12 text-teal-800 dark:text-teal-200 ring-1 ring-teal-500/35"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden truncate max-w-full">{short}</span>
                  <span className="hidden sm:inline truncate">{label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {type === "EXPENSE" && (
        <div>
          <label htmlFor="tx-bucket" className="block text-sm font-medium mb-1">
            Trừ vào Hũ tài chính
          </label>
          <select
            id="tx-bucket"
            name="bucketId"
            value={bucketId}
            onChange={(e) => setBucketId(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm focus:outline-2 focus:outline-indigo-500"
          >
            {buckets.map((b) => {
              const remaining = b.allocatedAmount - b.spentAmount;
              return (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.percentage}% · Còn {formatCompactVND(remaining)})
                </option>
              );
            })}
          </select>
        </div>
      )}

      {type === "INCOME" && !editTx && buckets.length > 0 && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Sparkles
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span className="text-sm font-bold">
                Bảng Xem trước Phân bổ Thu nhập ({activeMethod?.name})
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={resetPercentages}
                className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
              >
                Mặc định
              </button>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoAllocate}
                  onChange={(e) => setAutoAllocate(e.target.checked)}
                  className="rounded"
                />
                <span>Tự động chia vào hũ</span>
              </label>
            </div>
          </div>

          {autoAllocate && (
            <>
              <div className="space-y-2">
                {buckets.map((b) => {
                  const pct = customPercentages[b.id] ?? b.percentage;
                  const previewItem = allocationPreview.find(
                    (p) => p.bucketId === b.id
                  );
                  return (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-subtle)]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: b.color }}
                        />
                        <span className="text-xs font-medium truncate">
                          {b.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={100}
                          step={1}
                          aria-label={`Tỷ lệ phần trăm cho ${b.name}`}
                          value={pct}
                          onChange={(e) =>
                            setCustomPercentages((prev) => ({
                              ...prev,
                              [b.id]: Math.max(
                                0,
                                Math.min(100, Number(e.target.value) || 0)
                              ),
                            }))
                          }
                          className="w-14 sm:w-16 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-1.5 sm:px-2 py-1 text-xs text-right tabular-nums"
                        />
                        <span className="text-xs text-[var(--text-secondary)]">
                          %
                        </span>
                        <span className="text-xs font-bold tabular-nums w-22 sm:w-28 text-right text-emerald-600 dark:text-emerald-400">
                          +{formatVND(previewItem?.amount ?? 0)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-[var(--text-secondary)]">
                  Tổng tỷ lệ phân bổ:
                </span>
                <span
                  className={`font-bold tabular-nums ${
                    Math.abs(percentageTotal - 100) <= 0.1
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {percentageTotal}% / 100%
                </span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Split Bill (Group Expense -> Auto LENT DebtRecord) */}
      {type === "EXPENSE" && !editTx && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3.5 space-y-3">
          <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
            <span className="inline-flex items-center gap-2 text-xs font-bold">
              <Users className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              <span>Chia tiền nhóm (Split Bill)</span>
            </span>
            <input
              type="checkbox"
              checked={splitEnabled}
              onChange={(e) => setSplitEnabled(e.target.checked)}
              className="h-4 w-4 rounded accent-teal-600"
            />
          </label>
          {splitEnabled && (
            <div className="space-y-2.5 pt-1 border-t border-[var(--border-subtle)]">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="tx-split-ppl" className="block text-[11px] font-semibold mb-1">
                    Số người chia
                  </label>
                  <input
                    id="tx-split-ppl"
                    type="number"
                    inputMode="numeric"
                    min={2}
                    max={20}
                    value={splitPeople}
                    onChange={(e) =>
                      setSplitPeople(Math.max(2, Math.min(20, Number(e.target.value) || 2)))
                    }
                    className="w-full min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="tx-split-who" className="block text-[11px] font-semibold mb-1">
                    Nhóm / Bạn bè
                  </label>
                  <input
                    id="tx-split-who"
                    type="text"
                    placeholder="VD: Team bạn thân"
                    value={splitCounterparty}
                    onChange={(e) => setSplitCounterparty(e.target.value)}
                    className="w-full min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
              {parsedAmount > 0 && (
                <div className="flex items-center justify-between text-xs rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-subtle)] px-3 py-2 tabular-nums">
                  <span>
                    Phần bạn: <strong className="text-rose-600 dark:text-rose-400">{formatVND(splitMyShare)}</strong>
                  </span>
                  <span>
                    Ứng hộ (Công nợ): <strong className="text-emerald-600 dark:text-emerald-400">{formatVND(splitOwedAmount)}</strong>
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Event / Trip #Tags */}
      <div className="space-y-1.5">
        <label htmlFor="tx-tags" className="text-sm font-medium inline-flex items-center gap-1.5">
          <Hash className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          <span>Thẻ sự kiện / chuyến đi (tùy chọn)</span>
        </label>
        <input
          id="tx-tags"
          name="tags"
          type="text"
          placeholder="VD: dalat, annhom, tet2026"
          value={tagsInput}
          onChange={(e) => setTagsInput(e.target.value)}
          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:outline-2 focus:outline-teal-600"
        />
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap">
          {SUGGESTED_TAGS.map((tag) => {
            const active = tagsInput.toLowerCase().includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleSuggestedTag(tag)}
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border active:scale-95 transition-all ${
                  active
                    ? "border-teal-600 bg-teal-500/15 text-teal-800 dark:text-teal-200"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                }`}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label htmlFor="tx-note" className="block text-sm font-medium mb-1">
          Ghi chú (tùy chọn)
        </label>
        <input
          id="tx-note"
          name="note"
          type="text"
          placeholder="Thêm chi tiết hóa đơn hoặc ghi nhớ..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm focus:outline-2 focus:outline-indigo-500"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-400"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="sticky -bottom-4 sm:-bottom-5 -mx-4 sm:-mx-5 -mb-4 sm:-mb-5 px-4 sm:px-5 pt-3.5 pb-4 sm:pb-5 bg-[var(--bg-surface-solid)] border-t border-[var(--border-subtle)] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 z-10 shadow-[0_-8px_20px_-8px_rgba(12,23,32,0.12)]">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[var(--border-strong)] text-sm font-medium hover:bg-[var(--bg-subtle)] active:scale-[0.98] transition-all"
        >
          Hủy
        </button>
        <button
          type="submit"
          disabled={submitting}
          className={`min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white shadow-sm active:scale-[0.98] transition-all duration-150 disabled:opacity-60 ${
            type === "INCOME"
              ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500"
              : "bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500"
          }`}
        >
          <Check className="h-4 w-4" aria-hidden="true" />
          <span>
            {submitting
              ? "Đang lưu..."
              : editTx
                ? "Lưu thay đổi"
                : parsedAmount > 0
                  ? type === "INCOME" && autoAllocate
                    ? `Phân bổ ${formatCompactVND(parsedAmount)}`
                    : splitEnabled && !editTx
                      ? `Chia & Lưu ${formatCompactVND(splitMyShare)}`
                      : `Lưu ${formatCompactVND(parsedAmount)}`
                  : type === "INCOME" && autoAllocate
                    ? "Phân bổ ngay"
                    : "Lưu giao dịch"}
          </span>
        </button>
      </div>
    </form>
  );
}

export function TransactionModal({
  open,
  onClose,
  onSaved,
  categories,
  activeMethod,
  wallets,
  editTx,
  defaultType = "EXPENSE",
}: TransactionModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editTx ? "Chỉnh sửa giao dịch" : "Ghi nhận giao dịch mới"}
      subtitle={
        defaultType === "INCOME" || editTx?.type === "INCOME"
          ? `Tự động phân bổ thu nhập theo ${activeMethod?.name ?? "quy tắc đang bật"}`
          : "Ghi chép chi tiêu và trừ trực tiếp vào hũ tài chính"
      }
      maxWidth="680px"
    >
      {open && (
        <TransactionForm
          key={`${editTx?.id ?? "new"}-${defaultType}-${activeMethod?.id ?? ""}`}
          onClose={onClose}
          onSaved={onSaved}
          categories={categories}
          activeMethod={activeMethod}
          wallets={wallets}
          editTx={editTx}
          defaultType={defaultType}
        />
      )}
    </ModalDialog>
  );
}
