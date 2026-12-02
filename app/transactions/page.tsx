"use client";

import React, { useEffect, useState } from "react";
import {
  Plus,
  Search,
  Download,
  ScanLine,
  Pencil,
  Trash2,
  Filter,
  FileSpreadsheet,
} from "lucide-react";
import { formatVND, getMonthKey, PAYMENT_METHOD_LABELS } from "@/lib/format";
import { useToast } from "@/components/ToastProvider";
import { TransactionModal } from "@/components/TransactionModal";
import { ReceiptModal } from "@/components/ReceiptModal";
import { StatementImportModal } from "@/components/StatementImportModal";
import type {
  AllocationMethodDTO,
  CategoryDTO,
  TransactionDTO,
} from "@/types/finance";

export default function TransactionsPage() {
  const { pushToast } = useToast();
  const [transactions, setTransactions] = useState<TransactionDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [activeMethod, setActiveMethod] = useState<AllocationMethodDTO | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [reloadSeq, setReloadSeq] = useState(0);

  // Filters
  const [range, setRange] = useState("month");
  const [monthKey, setMonthKey] = useState(() => getMonthKey());
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [categoryId, setCategoryId] = useState("ALL");
  const [bucketId, setBucketId] = useState("ALL");
  const [paymentMethod, setPaymentMethod] = useState("ALL");
  const [search, setSearch] = useState("");

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editTx, setEditTx] = useState<TransactionDTO | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadMeta() {
      const res = await fetch(
        `/api/dashboard?month=${encodeURIComponent(monthKey)}`,
        { cache: "no-store" }
      );
      if (res.ok && !cancelled) {
        const json = await res.json();
        setCategories(json.categories ?? []);
        setActiveMethod(json.activeMethod ?? null);
      }
    }
    void loadMeta();
    return () => {
      cancelled = true;
    };
  }, [monthKey, reloadSeq]);

  useEffect(() => {
    let cancelled = false;
    async function loadTx() {
      const params = new URLSearchParams({
        range,
        month: monthKey,
        type: typeFilter,
        categoryId,
        bucketId,
        paymentMethod,
      });
      if (search.trim()) params.set("search", search.trim());
      if (range === "custom") {
        if (fromDate) params.set("from", fromDate);
        if (toDate) params.set("to", toDate);
      }

      try {
        const res = await fetch(`/api/transactions?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok && !cancelled) {
          const json = await res.json();
          setTransactions(json.transactions ?? []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadTx();
    return () => {
      cancelled = true;
    };
  }, [
    range,
    monthKey,
    fromDate,
    toDate,
    typeFilter,
    categoryId,
    bucketId,
    paymentMethod,
    search,
    reloadSeq,
  ]);

  const handleSaved = (
    alerts?: Array<{ severity: string; title: string; message: string }>
  ) => {
    setReloadSeq((s) => s + 1);
    pushToast({
      tone: "success",
      title: "Đã cập nhật sổ giao dịch",
    });
    const critical = alerts?.find(
      (a) => a.severity === "CRITICAL" || a.severity === "DANGER"
    );
    if (critical) {
      setTimeout(() => {
        pushToast({
          tone: "danger",
          title: critical.title,
          description: critical.message,
        });
      }, 350);
    }
  };

  const handleDelete = async (tx: TransactionDTO) => {
    if (
      !window.confirm(
        `Xóa giao dịch "${tx.description}" (${formatVND(tx.amount)})?`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/transactions/${tx.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      pushToast({
        tone: "success",
        title: "Đã xóa giao dịch",
      });
      setReloadSeq((s) => s + 1);
    }
  };

  const totalIncome = transactions
    .filter((t) => t.type === "INCOME")
    .reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === "EXPENSE")
    .reduce((s, t) => s + t.amount, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight">
            Sổ Giao Dịch Thông Minh
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Tìm kiếm, lọc chi tiết theo hũ tài chính, quét hóa đơn và xuất báo cáo Excel (.csv)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs sm:text-sm font-semibold transition-colors duration-200"
          >
            <FileSpreadsheet className="h-4 w-4 text-amber-500" aria-hidden="true" />
            <span>Import Sao kê</span>
          </button>

          <a
            href={`/api/export?month=${encodeURIComponent(range === "all" ? "all" : monthKey)}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs sm:text-sm font-semibold transition-colors duration-200"
          >
            <Download className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Xuất CSV</span>
          </a>

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs sm:text-sm font-semibold transition-colors duration-200"
          >
            <ScanLine className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>Quét hóa đơn</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditTx(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors duration-200"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm giao dịch</span>
          </button>
        </div>
      </div>

      {/* Filters inside semantic <search> */}
      <search className="surface-card rounded-[20px] p-5 space-y-3.5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          <Filter className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Bộ lọc giao dịch</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search
              className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <label htmlFor="tx-search" className="sr-only">
              Tìm mô tả hoặc ghi chú
            </label>
            <input
              id="tx-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mô tả, cửa hàng, ghi chú..."
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] pl-10 pr-3.5 py-2.5 text-sm"
            />
          </div>

          <select
            aria-label="Lọc theo khoảng thời gian"
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2.5 text-sm font-medium"
          >
            <option value="month">Theo tháng</option>
            <option value="today">Hôm nay</option>
            <option value="week">Tuần này</option>
            <option value="all">Tất cả thời gian</option>
            <option value="custom">Tùy chọn ngày</option>
          </select>

          <select
            aria-label="Lọc theo loại giao dịch"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2.5 text-sm font-medium"
          >
            <option value="ALL">Tất cả loại</option>
            <option value="INCOME">Thu nhập (INCOME)</option>
            <option value="EXPENSE">Chi tiêu (EXPENSE)</option>
            <option value="TRANSFER">Chuyển quỹ (TRANSFER)</option>
          </select>

          <select
            aria-label="Lọc theo phương thức thanh toán"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2.5 text-sm font-medium"
          >
            <option value="ALL">Mọi phương thức</option>
            <option value="BANK_TRANSFER">Chuyển khoản</option>
            <option value="CASH">Tiền mặt</option>
            <option value="E_WALLET">Ví điện tử</option>
            <option value="CREDIT_CARD">Thẻ tín dụng</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {range === "month" && (
            <input
              type="month"
              aria-label="Chọn tháng lọc"
              value={monthKey}
              onChange={(e) => e.target.value && setMonthKey(e.target.value)}
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2.5 text-sm font-medium"
            />
          )}
          {range === "custom" && (
            <div className="flex items-center gap-2 sm:col-span-2">
              <input
                type="date"
                aria-label="Từ ngày"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2.5 text-sm"
              />
              <span className="text-xs text-[var(--text-muted)]">→</span>
              <input
                type="date"
                aria-label="Đến ngày"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2.5 text-sm"
              />
            </div>
          )}

          <select
            aria-label="Lọc theo danh mục"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2.5 text-sm font-medium"
          >
            <option value="ALL">Tất cả danh mục</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.type === "INCOME" ? "Thu" : "Chi"})
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo hũ tài chính"
            value={bucketId}
            onChange={(e) => setBucketId(e.target.value)}
            className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2.5 text-sm font-medium"
          >
            <option value="ALL">Tất cả hũ tài chính</option>
            {(activeMethod?.buckets ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </search>

      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card rounded-2xl px-4 py-3.5 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Số giao dịch
          </span>
          <strong className="text-base font-bold tabular-nums">
            {transactions.length}
          </strong>
        </div>
        <div className="surface-card rounded-2xl px-4 py-3.5 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Tổng Thu (bộ lọc)
          </span>
          <strong className="text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            +{formatVND(totalIncome)}
          </strong>
        </div>
        <div className="surface-card rounded-2xl px-4 py-3.5 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Tổng Chi (bộ lọc)
          </span>
          <strong className="text-base font-bold tabular-nums text-rose-600 dark:text-rose-400">
            -{formatVND(totalExpense)}
          </strong>
        </div>
      </div>

      {/* Mobile Card List (visible on < md for effortless 375px reading) */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="surface-card rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
            Đang tải danh sách giao dịch...
          </div>
        ) : transactions.length === 0 ? (
          <div className="surface-card rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
            Không tìm thấy giao dịch nào khớp bộ lọc.
          </div>
        ) : (
          transactions.map((tx) => (
            <div
              key={tx.id}
              className="surface-card rounded-2xl p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-[var(--text-primary)] leading-snug">
                    {tx.description}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    {new Date(tx.date).toLocaleDateString("vi-VN")} ·{" "}
                    {PAYMENT_METHOD_LABELS[tx.paymentMethod] ?? tx.paymentMethod}
                  </p>
                </div>
                <span
                  className={`text-sm font-bold tabular-nums shrink-0 ${
                    tx.type === "INCOME"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : tx.type === "TRANSFER"
                        ? "text-blue-600 dark:text-blue-400"
                        : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {tx.type === "INCOME"
                    ? "+"
                    : tx.type === "EXPENSE"
                      ? "-"
                      : ""}
                  {formatVND(tx.amount)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
                    {tx.category?.name ??
                      (tx.type === "TRANSFER" ? "Chuyển quỹ" : "Khác")}
                  </span>
                  {tx.bucket?.name && (
                    <span className="text-[11px] text-[var(--text-muted)] truncate">
                      {tx.bucket.name}
                    </span>
                  )}
                </div>
                <div className="inline-flex items-center gap-1 shrink-0">
                  {tx.type !== "TRANSFER" && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditTx(tx);
                        setModalOpen(true);
                      }}
                      aria-label={`Sửa ${tx.description}`}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-blue-600"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(tx)}
                    aria-label={`Xóa ${tx.description}`}
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-rose-500/12 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Accessible Responsive Table */}
      <div className="hidden md:block surface-card rounded-[20px] overflow-hidden">
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="tx-table-caption"
          className="table-wrapper max-h-[620px]"
        >
          <table className="w-full text-left border-collapse">
            <caption id="tx-table-caption" className="sr-only">
              Bảng lịch sử giao dịch thu chi cá nhân
            </caption>
            <thead className="sticky top-0 z-10 bg-[var(--bg-subtle)] border-b border-[var(--border-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="py-3.5 px-4">Ngày</th>
                <th className="py-3.5 px-4">Mô tả</th>
                <th className="py-3.5 px-4">Danh mục</th>
                <th className="py-3.5 px-4">Hũ / Phân bổ</th>
                <th className="py-3.5 px-4">Thanh toán</th>
                <th className="py-3.5 px-4 text-right">Số tiền</th>
                <th className="py-3.5 pl-4 pr-6 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-sm text-[var(--text-muted)]"
                  >
                    Đang tải danh sách giao dịch...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-sm text-[var(--text-muted)]"
                  >
                    Không tìm thấy giao dịch nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr
                    key={tx.id}
                    className="hover:bg-[var(--bg-subtle)]/55 transition-colors duration-150"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs font-medium text-[var(--text-muted)] tabular-nums">
                      {new Date(tx.date).toLocaleDateString("vi-VN")}
                    </td>
                    <td className="py-3.5 px-4 min-w-[200px]">
                      <p className="font-semibold text-[var(--text-primary)]">
                        {tx.description}
                      </p>
                      {tx.note && (
                        <p className="text-xs text-[var(--text-muted)] mt-0.5">
                          {tx.note}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
                        {tx.category?.name ??
                          (tx.type === "TRANSFER" ? "Chuyển quỹ" : "Khác")}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                      {tx.type === "INCOME" ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          {tx.isAllocated ? "Đã chia vào các hũ" : "Chưa phân bổ"}
                        </span>
                      ) : tx.type === "TRANSFER" ? (
                        <span className="text-blue-600 dark:text-blue-400 font-semibold">
                          {tx.bucket?.name} → {tx.toBucket?.name}
                        </span>
                      ) : (
                        <span className="font-medium text-[var(--text-secondary)]">
                          {tx.bucket?.name ?? "—"}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-[var(--text-secondary)]">
                      {PAYMENT_METHOD_LABELS[tx.paymentMethod] ?? tx.paymentMethod}
                    </td>
                    <td
                      className={`py-3.5 px-4 whitespace-nowrap text-right font-bold tabular-nums ${
                        tx.type === "INCOME"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : tx.type === "TRANSFER"
                            ? "text-blue-600 dark:text-blue-400"
                            : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {tx.type === "INCOME"
                        ? "+"
                        : tx.type === "EXPENSE"
                          ? "-"
                          : ""}
                      {formatVND(tx.amount)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        {tx.type !== "TRANSFER" && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditTx(tx);
                              setModalOpen(true);
                            }}
                            aria-label={`Sửa ${tx.description}`}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-blue-600 transition-colors"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(tx)}
                          aria-label={`Xóa ${tx.description}`}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-rose-500/12 hover:text-rose-600 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <TransactionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
        categories={categories}
        activeMethod={activeMethod}
        editTx={editTx}
      />

      <ReceiptModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onSaved={handleSaved}
        categories={categories}
        buckets={activeMethod?.buckets ?? []}
      />

      <StatementImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => setReloadSeq((s) => s + 1)}
      />
    </div>
  );
}
