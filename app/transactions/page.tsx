"use client";

import React, { useEffect, useState } from "react";
import {
  Plus,
  Search,
  Download,
  ScanLine,
  Pencil,
  Trash2,
  SlidersHorizontal,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  formatCompactVND,
  formatVND,
  getMonthKey,
  PAYMENT_METHOD_LABELS,
} from "@/lib/format";
import { useToast } from "@/components/ToastProvider";
import { IconBadge } from "@/components/IconBadge";
import { TransactionModal } from "@/components/TransactionModal";
import { ReceiptModal } from "@/components/ReceiptModal";
import { StatementImportModal } from "@/components/StatementImportModal";
import type {
  AllocationMethodDTO,
  CategoryDTO,
  TransactionDTO,
} from "@/types/finance";

const TYPE_PILLS = [
  { value: "ALL", label: "Tất cả" },
  { value: "EXPENSE", label: "Chi tiêu" },
  { value: "INCOME", label: "Thu nhập" },
  { value: "TRANSFER", label: "Chuyển quỹ" },
];

const QUICK_RANGE_PILLS = [
  { value: "today", label: "Hôm nay" },
  { value: "week", label: "Tuần này" },
  { value: "month", label: "Tháng này" },
];

function formatDayGroupLabel(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yestKey = `${yest.getFullYear()}-${yest.getMonth()}-${yest.getDate()}`;
  const dKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

  if (dKey === todayKey) return "Hôm nay";
  if (dKey === yestKey) return "Hôm qua";
  return d.toLocaleDateString("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function getLocalDayKey(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function SwipeableTxCard({
  tx,
  onEdit,
  onDelete,
  onSelectTag,
}: {
  tx: TransactionDTO;
  onEdit: () => void;
  onDelete: () => void;
  onSelectTag: (tag: string) => void;
}) {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startXRef = React.useRef<number | null>(null);
  const startYRef = React.useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
    startYRef.current = e.touches[0].clientY;
    setDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startXRef.current === null || startYRef.current === null) return;
    const dx = e.touches[0].clientX - startXRef.current;
    const dy = e.touches[0].clientY - startYRef.current;
    if (Math.abs(dy) > Math.abs(dx)) return;
    if (dx < 0) {
      setOffsetX(Math.max(-108, dx));
    } else if (offsetX < 0) {
      setOffsetX(Math.min(0, offsetX + dx));
    }
  };

  const handleTouchEnd = () => {
    setDragging(false);
    setOffsetX((curr) => (curr < -48 ? -104 : 0));
    startXRef.current = null;
    startYRef.current = null;
  };

  const isRevealed = offsetX < -4;

  return (
    <div className="relative overflow-hidden rounded-2xl">
      {/* Revealed quick action strip on swipe-left (hidden at rest so zero bleed-through) */}
      <div
        aria-hidden={!isRevealed}
        className={`absolute inset-y-0 right-0 w-[104px] flex items-stretch transition-opacity duration-150 ${
          isRevealed ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
      >
        {tx.type !== "TRANSFER" && (
          <button
            type="button"
            tabIndex={isRevealed ? 0 : -1}
            onClick={() => {
              setOffsetX(0);
              onEdit();
            }}
            aria-label={`Sửa nhanh ${tx.description}`}
            className="flex-1 bg-sky-600 text-white flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>Sửa</span>
          </button>
        )}
        <button
          type="button"
          tabIndex={isRevealed ? 0 : -1}
          onClick={() => {
            setOffsetX(0);
            onDelete();
          }}
          aria-label={`Xóa nhanh ${tx.description}`}
          className="flex-1 bg-rose-600 text-white flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>Xóa</span>
        </button>
      </div>

      {/* Foreground Card (opaque solid surface so action strip never shows behind) */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          backgroundColor: "var(--bg-surface-solid)",
          transform: `translateX(${offsetX}px)`,
          transition: dragging ? "none" : "transform 180ms ease-out",
        }}
        className="surface-card rounded-2xl p-3.5 space-y-2.5 relative"
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <IconBadge
              name={tx.category?.icon ?? "Wallet"}
              color={
                tx.type === "INCOME"
                  ? "#10B981"
                  : tx.type === "TRANSFER"
                    ? "#0284C7"
                    : tx.category?.color ?? "#64748B"
              }
              size={16}
              className="h-9 w-9 mt-0.5"
            />
            <div className="min-w-0">
              <p className="font-semibold text-sm text-[var(--text-primary)] leading-snug">
                {tx.description}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                {tx.toPaymentMethod
                  ? `${PAYMENT_METHOD_LABELS[tx.paymentMethod] ?? tx.paymentMethod} → ${PAYMENT_METHOD_LABELS[tx.toPaymentMethod] ?? tx.toPaymentMethod}`
                  : PAYMENT_METHOD_LABELS[tx.paymentMethod] ?? tx.paymentMethod}
                {tx.bucket?.name ? ` · ${tx.bucket.name}` : ""}
              </p>
            </div>
          </div>
          <span
            className={`text-sm font-bold tabular-nums shrink-0 ${
              tx.type === "INCOME"
                ? "text-emerald-600 dark:text-emerald-400"
                : tx.type === "TRANSFER"
                  ? "text-sky-600 dark:text-sky-400"
                  : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {tx.type === "INCOME" ? "+" : tx.type === "EXPENSE" ? "-" : ""}
            {formatVND(tx.amount)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
              {tx.category?.name ??
                (tx.toPaymentMethod
                  ? "Chuyển ví"
                  : tx.type === "TRANSFER"
                    ? "Chuyển quỹ"
                    : "Khác")}
            </span>
            {tx.tags &&
              tx.tags
                .split(",")
                .filter(Boolean)
                .map((tg) => (
                  <button
                    key={tg}
                    type="button"
                    onClick={() => onSelectTag(tg)}
                    className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-teal-500/12 text-teal-800 dark:text-teal-200"
                  >
                    #{tg}
                  </button>
                ))}
          </div>
          <div className="inline-flex items-center gap-1.5 shrink-0">
            {tx.type !== "TRANSFER" && (
              <button
                type="button"
                onClick={onEdit}
                aria-label={`Sửa ${tx.description}`}
                className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-[var(--bg-subtle)]/80 text-[var(--text-secondary)] hover:text-teal-600 active:scale-95 transition-all"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onDelete}
              aria-label={`Xóa ${tx.description}`}
              className="h-9 w-9 inline-flex items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 active:scale-95 transition-all"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TransactionsPage() {
  const { pushToast } = useToast();
  const [transactions, setTransactions] = useState<TransactionDTO[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [wallets, setWallets] = useState<import("@/types/finance").WalletDTO[]>([]);
  const [activeMethod, setActiveMethod] = useState<AllocationMethodDTO | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [reloadSeq, setReloadSeq] = useState(0);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkCategoryId, setBulkCategoryId] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  // Filters
  const [range, setRange] = useState("month");
  const [monthKey, setMonthKey] = useState(() => getMonthKey());
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [categoryId, setCategoryId] = useState("ALL");
  const [bucketId, setBucketId] = useState("ALL");
  const [paymentMethod, setPaymentMethod] = useState("ALL");
  const [walletIdFilter, setWalletIdFilter] = useState("ALL");
  const [tagFilter, setTagFilter] = useState("");
  const [search, setSearch] = useState("");

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [editTx, setEditTx] = useState<TransactionDTO | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  // Sync deep-link filters from Dashboard wallet/bucket/heatmap/tag taps
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const params = new URLSearchParams(window.location.search);
      const bId = params.get("bucketId");
      const pm = params.get("paymentMethod");
      const wId = params.get("walletId");
      const t = params.get("type");
      const tg = params.get("tag");
      const r = params.get("range");
      const f = params.get("from");
      const to = params.get("to");
      if (bId) setBucketId(bId);
      if (pm) setPaymentMethod(pm);
      if (wId) setWalletIdFilter(wId);
      if (t) setTypeFilter(t);
      if (tg) setTagFilter(tg);
      if (r) setRange(r);
      if (f) setFromDate(f);
      if (to) setToDate(to);
    });
    return () => {
      cancelled = true;
    };
  }, []);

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
        setWallets(json.wallets ?? []);
      }
    }
    void loadMeta();
    return () => {
      cancelled = true;
    };
  }, [monthKey, reloadSeq]);

  const buildFilterParams = (offsetVal = 0) => {
    const params = new URLSearchParams({
      range,
      month: monthKey,
      type: typeFilter,
      categoryId,
      bucketId,
      paymentMethod,
      limit: "50",
      offset: String(offsetVal),
    });
    if (walletIdFilter !== "ALL") params.set("walletId", walletIdFilter);
    if (search.trim()) params.set("search", search.trim());
    if (tagFilter.trim()) params.set("tag", tagFilter.trim());
    if (range === "custom") {
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);
    }
    return params;
  };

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
        limit: "50",
        offset: "0",
      });
      if (walletIdFilter !== "ALL") params.set("walletId", walletIdFilter);
      if (search.trim()) params.set("search", search.trim());
      if (tagFilter.trim()) params.set("tag", tagFilter.trim());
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
          setTotalCount(json.total ?? (json.transactions?.length ?? 0));
          setHasMore(Boolean(json.hasMore));
          setSelectedIds(new Set());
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
    walletIdFilter,
    tagFilter,
    search,
    reloadSeq,
  ]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const params = buildFilterParams(transactions.length);
      const res = await fetch(`/api/transactions?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setTransactions((prev) => [...prev, ...(json.transactions ?? [])]);
        setHasMore(Boolean(json.hasMore));
        setTotalCount(json.total ?? totalCount);
      }
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleSelectTx = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === transactions.length && transactions.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(transactions.map((t) => t.id)));
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!window.confirm(`Xóa vĩnh viễn ${selectedIds.size} giao dịch đã chọn?`)) return;
    setBulkBusy(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });
      if (res.ok) {
        const data = await res.json();
        setSelectedIds(new Set());
        setReloadSeq((s) => s + 1);
        pushToast({ tone: "success", title: `Đã xóa ${data.deletedCount} giao dịch` });
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkCategoryUpdate = async () => {
    if (selectedIds.size === 0 || !bulkCategoryId) return;
    setBulkBusy(true);
    try {
      const cat = categories.find((c) => c.id === bulkCategoryId);
      const res = await fetch("/api/transactions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: Array.from(selectedIds),
          categoryId: bulkCategoryId,
          ...(cat?.defaultBucketId ? { bucketId: cat.defaultBucketId } : {}),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSelectedIds(new Set());
        setBulkCategoryId("");
        setReloadSeq((s) => s + 1);
        pushToast({
          tone: "success",
          title: `Đã đổi danh mục cho ${data.updatedCount} giao dịch`,
        });
      }
    } finally {
      setBulkBusy(false);
    }
  };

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

  const activeAdvancedFilterCount = [
    range !== "month",
    categoryId !== "ALL",
    bucketId !== "ALL",
    paymentMethod !== "ALL",
    Boolean(tagFilter),
  ].filter(Boolean).length;

  const totalIncome = transactions
    .filter((t) => t.type === "INCOME")
    .reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === "EXPENSE")
    .reduce((s, t) => s + t.amount, 0);

  // Group transactions by local calendar day for mobile timeline
  const dayGroups = React.useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; expense: number; income: number; items: TransactionDTO[] }
    >();
    for (const tx of transactions) {
      const k = getLocalDayKey(tx.date);
      let grp = map.get(k);
      if (!grp) {
        grp = {
          key: k,
          label: formatDayGroupLabel(tx.date),
          expense: 0,
          income: 0,
          items: [],
        };
        map.set(k, grp);
      }
      grp.items.push(tx);
      if (tx.type === "EXPENSE") grp.expense += tx.amount;
      if (tx.type === "INCOME") grp.income += tx.amount;
    }
    return Array.from(map.values());
  }, [transactions]);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="hidden md:block">
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight">
            Sổ Giao Dịch Thông Minh
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Tìm kiếm, lọc chi tiết theo hũ tài chính, quét hóa đơn và xuất báo cáo Excel (.csv)
          </p>
        </div>

        {/* Action tools: scrollable horizontal strip on mobile, flex-wrap on desktop */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 sm:mx-0 sm:px-0 sm:flex-wrap sm:overflow-visible">
          <button
            type="button"
            onClick={() => {
              setEditTx(null);
              setModalOpen(true);
            }}
            className="shrink-0 min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-xs sm:text-sm font-semibold active:scale-95 transition-all"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm</span>
          </button>

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="shrink-0 min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs sm:text-sm font-semibold active:scale-95 transition-all"
          >
            <ScanLine className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>Quét HĐ</span>
          </button>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="shrink-0 min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs sm:text-sm font-semibold active:scale-95 transition-all"
          >
            <FileSpreadsheet className="h-4 w-4 text-amber-500" aria-hidden="true" />
            <span>Sao kê</span>
          </button>

          <a
            href={`/api/export?month=${encodeURIComponent(range === "all" ? "all" : monthKey)}`}
            className="shrink-0 min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs sm:text-sm font-semibold active:scale-95 transition-all"
          >
            <Download className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Xuất CSV</span>
          </a>
        </div>
      </div>

      {/* Filters inside semantic <search> — Compact Search + Pills + Collapsible Advanced Drawer on Mobile */}
      <search className="surface-card rounded-3xl p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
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
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] pl-10 pr-3.5 py-2 text-base sm:text-sm"
            />
          </div>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            aria-expanded={mobileFiltersOpen}
            className={`md:hidden shrink-0 h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-semibold transition-all active:scale-95 ${
              mobileFiltersOpen || activeAdvancedFilterCount > 0
                ? "border-teal-600 bg-teal-600/10 text-teal-700 dark:text-teal-300"
                : "border-[var(--border-strong)] bg-[var(--bg-surface-solid)] text-[var(--text-secondary)]"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Lọc</span>
            {activeAdvancedFilterCount > 0 && (
              <span className="h-5 min-w-[20px] px-1 rounded-full bg-teal-600 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                {activeAdvancedFilterCount}
              </span>
            )}
            {mobileFiltersOpen ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Quick Type Pills + Quick Date Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {TYPE_PILLS.map((pill) => {
            const active = typeFilter === pill.value;
            return (
              <button
                key={pill.value}
                type="button"
                onClick={() => setTypeFilter(pill.value)}
                aria-pressed={active}
                className={`shrink-0 min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all active:scale-95 ${
                  active
                    ? "bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-sm"
                    : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {QUICK_RANGE_PILLS.map((rp) => {
            const active = range === rp.value;
            return (
              <button
                key={rp.value}
                type="button"
                onClick={() => setRange(rp.value)}
                aria-pressed={active}
                className={`shrink-0 min-h-[34px] px-3 py-1 rounded-full text-[11px] font-semibold border transition-all active:scale-95 ${
                  active
                    ? "border-teal-500/40 bg-teal-500/12 text-teal-700 dark:text-teal-300"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] text-[var(--text-muted)]"
                }`}
              >
                {rp.label}
              </button>
            );
          })}
          {tagFilter && (
            <span className="shrink-0 min-h-[34px] inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold bg-teal-500/15 text-teal-800 dark:text-teal-200">
              #{tagFilter}
            </span>
          )}
          {(activeAdvancedFilterCount > 0 || typeFilter !== "ALL" || search.trim()) && (
            <button
              type="button"
              onClick={() => {
                setRange("month");
                setFromDate("");
                setToDate("");
                setTypeFilter("ALL");
                setCategoryId("ALL");
                setBucketId("ALL");
                setPaymentMethod("ALL");
                setTagFilter("");
                setSearch("");
              }}
              className="shrink-0 min-h-[34px] px-3 py-1 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-300 active:scale-95 transition-all"
            >
              Xóa lọc
            </button>
          )}
          {range === "month" && (
            <input
              type="month"
              aria-label="Chọn tháng lọc"
              value={monthKey}
              onChange={(e) => e.target.value && setMonthKey(e.target.value)}
              className="md:hidden shrink-0 ml-auto min-h-[34px] rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-1 text-xs font-semibold"
            />
          )}
        </div>

        {/* Advanced filters: collapsible on mobile, always shown on desktop */}
        <div
          className={`${
            mobileFiltersOpen ? "grid" : "hidden md:grid"
          } grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1`}
        >
          <select
            aria-label="Lọc theo khoảng thời gian"
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm font-medium"
          >
            <option value="month">Theo tháng</option>
            <option value="today">Hôm nay</option>
            <option value="week">Tuần này</option>
            <option value="all">Tất cả thời gian</option>
            <option value="custom">Tùy chọn ngày</option>
          </select>

          {range === "month" && (
            <input
              type="month"
              aria-label="Chọn tháng lọc"
              value={monthKey}
              onChange={(e) => e.target.value && setMonthKey(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm font-medium"
            />
          )}

          {range === "custom" && (
            <div className="flex items-center gap-2 sm:col-span-2">
              <input
                type="date"
                aria-label="Từ ngày"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm"
              />
              <span className="text-xs text-[var(--text-muted)]">→</span>
              <input
                type="date"
                aria-label="Đến ngày"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm"
              />
            </div>
          )}

          <select
            aria-label="Lọc theo danh mục"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm font-medium"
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
            className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm font-medium"
          >
            <option value="ALL">Tất cả hũ tài chính</option>
            {(activeMethod?.buckets ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo phương thức thanh toán"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3 py-2 text-sm font-medium"
          >
            <option value="ALL">Mọi phương thức</option>
            <option value="BANK_TRANSFER">Chuyển khoản</option>
            <option value="CASH">Tiền mặt</option>
            <option value="E_WALLET">Ví điện tử</option>
            <option value="CREDIT_CARD">Thẻ tín dụng</option>
          </select>
        </div>
      </search>

      {/* Summary strip — Compact 3-Column Row on Mobile */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="surface-card rounded-2xl px-3 sm:px-4 py-2.5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5">
          <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Số GD
          </span>
          <strong className="text-sm sm:text-base font-bold tabular-nums">
            {totalCount > transactions.length
              ? `${transactions.length}/${totalCount}`
              : transactions.length}
          </strong>
        </div>
        <div className="surface-card rounded-2xl px-3 sm:px-4 py-2.5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5">
          <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Tổng Thu
          </span>
          <strong className="text-sm sm:text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
            <span className="sm:hidden">+{formatCompactVND(totalIncome)}</span>
            <span className="hidden sm:inline">+{formatVND(totalIncome)}</span>
          </strong>
        </div>
        <div className="surface-card rounded-2xl px-3 sm:px-4 py-2.5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5">
          <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Tổng Chi
          </span>
          <strong className="text-sm sm:text-base font-bold tabular-nums text-rose-600 dark:text-rose-400 truncate">
            <span className="sm:hidden">-{formatCompactVND(totalExpense)}</span>
            <span className="hidden sm:inline">-{formatVND(totalExpense)}</span>
          </strong>
        </div>
      </div>

      {/* Bulk Action Bar when items selected */}
      {selectedIds.size > 0 && (
        <div className="surface-card rounded-2xl p-3 border-teal-500/40 bg-teal-500/[0.06] flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <span className="font-bold text-teal-800 dark:text-teal-200">
            Đã chọn {selectedIds.size} giao dịch
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Chọn danh mục đổi hàng loạt"
              value={bulkCategoryId}
              onChange={(e) => setBulkCategoryId(e.target.value)}
              className="min-h-[36px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-2.5 py-1 text-xs font-medium"
            >
              <option value="">Đổi danh mục thành...</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={bulkBusy || !bulkCategoryId}
              onClick={handleBulkCategoryUpdate}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold disabled:opacity-40"
            >
              Áp dụng
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleBulkDelete}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold disabled:opacity-40"
            >
              Xóa ({selectedIds.size})
            </button>
          </div>
        </div>
      )}

      {/* Mobile Date-Grouped Card List with Swipe-to-Reveal Actions */}
      <div className="md:hidden space-y-4">
        {loading ? (
          <div className="surface-card rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
            Đang tải danh sách giao dịch...
          </div>
        ) : dayGroups.length === 0 ? (
          <div className="surface-card rounded-2xl p-8 text-center text-sm text-[var(--text-muted)]">
            Không tìm thấy giao dịch nào khớp bộ lọc.
          </div>
        ) : (
          dayGroups.map((group) => (
            <div key={group.key} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-[var(--text-secondary)]">
                  {group.label}
                </span>
                <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums">
                  {group.income > 0 && (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      +{formatCompactVND(group.income)}
                    </span>
                  )}
                  {group.expense > 0 && (
                    <span className="text-rose-600 dark:text-rose-400">
                      -{formatCompactVND(group.expense)}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                {group.items.map((tx) => (
                  <SwipeableTxCard
                    key={tx.id}
                    tx={tx}
                    onEdit={() => {
                      setEditTx(tx);
                      setModalOpen(true);
                    }}
                    onDelete={() => handleDelete(tx)}
                    onSelectTag={(tg) => setTagFilter(tg)}
                  />
                ))}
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
                <th className="py-3.5 pl-4 pr-2 w-9">
                  <input
                    type="checkbox"
                    aria-label="Chọn tất cả giao dịch"
                    checked={transactions.length > 0 && selectedIds.size === transactions.length}
                    onChange={toggleSelectAll}
                    className="h-4 w-4 rounded accent-teal-600"
                  />
                </th>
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
                    colSpan={8}
                    className="py-12 text-center text-sm text-[var(--text-muted)]"
                  >
                    Đang tải danh sách giao dịch...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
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
                    <td className="py-3.5 pl-4 pr-2">
                      <input
                        type="checkbox"
                        aria-label={`Chọn giao dịch ${tx.description}`}
                        checked={selectedIds.has(tx.id)}
                        onChange={() => toggleSelectTx(tx.id)}
                        className="h-4 w-4 rounded accent-teal-600"
                      />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs font-medium text-[var(--text-muted)] tabular-nums">
                      {new Date(tx.date).toLocaleDateString("vi-VN")}
                    </td>
                    <td className="py-3.5 px-4 min-w-[200px]">
                      <p className="font-semibold text-[var(--text-primary)]">
                        {tx.description}
                      </p>
                      {tx.tags && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {tx.tags
                            .split(",")
                            .filter(Boolean)
                            .map((tg) => (
                              <button
                                key={tg}
                                type="button"
                                onClick={() => setTagFilter(tg)}
                                className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-teal-500/12 text-teal-800 dark:text-teal-200"
                              >
                                #{tg}
                              </button>
                            ))}
                        </div>
                      )}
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
                        <span className="text-sky-600 dark:text-sky-400 font-semibold">
                          {tx.toPaymentMethod
                            ? `${PAYMENT_METHOD_LABELS[tx.paymentMethod] ?? tx.paymentMethod} → ${PAYMENT_METHOD_LABELS[tx.toPaymentMethod] ?? tx.toPaymentMethod}`
                            : `${tx.bucket?.name} → ${tx.toBucket?.name}`}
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
                            className="p-2 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-blue-600 transition-colors"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(tx)}
                          aria-label={`Xóa ${tx.description}`}
                          className="p-2 rounded-lg text-[var(--text-muted)] hover:bg-rose-500/12 hover:text-rose-600 transition-colors"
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

      {/* Load More Pagination */}
      {hasMore && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={loadingMore}
            onClick={handleLoadMore}
            className="min-h-[42px] px-5 py-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] text-xs font-semibold transition-colors disabled:opacity-50"
          >
            {loadingMore
              ? "Đang tải thêm..."
              : `Tải thêm giao dịch (${transactions.length}/${totalCount})`}
          </button>
        </div>
      )}

      {/* Mobile Floating Quick-Add FAB */}
      <button
        type="button"
        onClick={() => {
          setEditTx(null);
          setModalOpen(true);
        }}
        aria-label="Thêm giao dịch mới"
        style={{ bottom: "calc(5.25rem + env(safe-area-inset-bottom, 0px))" }}
        className="md:hidden fixed right-4 z-20 h-14 w-14 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-lg shadow-teal-600/35 flex items-center justify-center active:scale-95 transition-transform"
      >
        <Plus className="h-6 w-6 stroke-[2.5]" aria-hidden="true" />
      </button>

      <TransactionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
        categories={categories}
        activeMethod={activeMethod}
        wallets={wallets}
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
