"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Plus,
  Trash2,
  Calculator,
  Sparkles,
  Layers,
  AlertCircle,
} from "lucide-react";
import { formatVND, parseVietnameseAmount } from "@/lib/format";
import { calculateAllocation, validatePercentages } from "@/lib/allocation-engine";
import { useToast } from "@/components/ToastProvider";
import type { AllocationMethodDTO } from "@/types/finance";

interface EditableCustomBucket {
  id?: string;
  name: string;
  code: string;
  percentage: number;
  bucketType: string;
  color: string;
  icon: string;
}

const BUCKET_COLORS = [
  "#2563EB",
  "#10B981",
  "#F59E0B",
  "#8B5CF6",
  "#EC4899",
  "#06B6D4",
  "#E11D48",
  "#4F46E5",
];

const METHOD_AUDIENCE: Record<string, string> = {
  "50_30_20": "Thu nhập ổn định, mới bắt đầu quản lý tài chính",
  "6_JARS": "Muốn quản trị toàn diện và cân bằng cuộc sống",
  PAY_YOURSELF_FIRST: "Hay vung tay quá trán, cần khóa cứng kỷ luật tiết kiệm",
  "80_20": "Thích sự tối giản, ít thao tác chia nhỏ",
  CUSTOM: "Hoàn cảnh đặc thù (trả nợ, nuôi con nhỏ, gom tiền mua nhà...)",
};

export default function AllocationLabPage() {
  const { pushToast } = useToast();
  const [methods, setMethods] = useState<AllocationMethodDTO[]>([]);
  const [activeMethodId, setActiveMethodId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [simInput, setSimInput] = useState("25tr");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reloadSeq, setReloadSeq] = useState(0);

  const [customBuckets, setCustomBuckets] = useState<EditableCustomBucket[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/allocation-methods", {
          cache: "no-store",
        });
        if (res.ok && !cancelled) {
          const json = await res.json();
          const loadedMethods: AllocationMethodDTO[] = json.methods ?? [];
          setMethods(loadedMethods);
          setActiveMethodId(json.activeMethodId ?? null);
          setSelectedId(
            (prev) => prev ?? json.activeMethodId ?? loadedMethods[0]?.id ?? null
          );

          const customMethod = loadedMethods.find((m) => m.code === "CUSTOM");
          if (customMethod) {
            setCustomBuckets(
              customMethod.buckets.map((b) => ({
                id: b.id,
                name: b.name,
                code: b.code,
                percentage: b.percentage,
                bucketType: b.bucketType,
                color: b.color,
                icon: b.icon,
              }))
            );
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadSeq]);

  const selectedMethod = useMemo(
    () => methods.find((m) => m.id === selectedId) ?? methods[0] ?? null,
    [methods, selectedId]
  );

  const simSalary = useMemo(
    () => parseVietnameseAmount(simInput) ?? 25_000_000,
    [simInput]
  );

  const simBreakdown = useMemo(() => {
    if (!selectedMethod) return [];
    const sourceBuckets =
      selectedMethod.code === "CUSTOM"
        ? customBuckets.map((b, i) => ({
            id: b.id ?? `temp-${i}`,
            name: b.name,
            code: b.code,
            percentage: b.percentage,
            bucketType: b.bucketType,
            color: b.color,
          }))
        : selectedMethod.buckets;
    return calculateAllocation(simSalary, sourceBuckets);
  }, [selectedMethod, customBuckets, simSalary]);

  const customValidation = useMemo(
    () => validatePercentages(customBuckets),
    [customBuckets]
  );

  const handleActivateMethod = async (method: AllocationMethodDTO) => {
    setSaving(true);
    try {
      const res = await fetch("/api/allocation-methods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ methodId: method.id }),
      });
      if (res.ok) {
        setActiveMethodId(method.id);
        setReloadSeq((s) => s + 1);
        pushToast({
          tone: "success",
          title: `Đã kích hoạt: ${method.name}`,
          description:
            "Các hũ tài chính và quy tắc chia thu nhập đã được cập nhật.",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCustom = async () => {
    if (!customValidation.valid) {
      pushToast({
        tone: "danger",
        title: "Tỷ lệ chưa hợp lệ",
        description: customValidation.error,
      });
      return;
    }
    const customMethod = methods.find((m) => m.code === "CUSTOM");
    if (!customMethod) return;

    setSaving(true);
    try {
      const res = await fetch("/api/allocation-methods", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          methodId: customMethod.id,
          buckets: customBuckets,
          activate: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({
          tone: "danger",
          title: "Không thể lưu cấu hình Tùy chỉnh",
          description: data.error,
        });
        return;
      }
      setReloadSeq((s) => s + 1);
      pushToast({
        tone: "success",
        title: "Đã lưu & kích hoạt cấu hình Tùy chỉnh (100%)",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="h-72 rounded-[20px] bg-[var(--bg-subtle)] animate-pulse" />
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="hidden md:block text-2xl sm:text-[26px] font-bold tracking-tight">
          Phân Bổ Tiền &amp; Mô Phỏng (Allocation Lab)
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-muted)] md:mt-1">
          <span className="md:hidden">Vuốt ngang chọn 1 trong 5 phương pháp · </span>
          So sánh quy tắc chia lương và tùy chỉnh hũ theo hoàn cảnh riêng.
        </p>
      </div>

      {/* 5 Method Bento Cards — Horizontal Snap Carousel on Mobile, Bento Grid on Desktop */}
      <section aria-label="Danh sách 5 phương pháp phân bổ">
        <div className="flex md:grid md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar -mx-3.5 px-3.5 md:mx-0 md:px-0 pb-1">
          {methods.map((m) => {
            const isActive = m.id === activeMethodId;
            const isSelected = m.id === selectedMethod?.id;
            return (
              <div
                key={m.id}
                onClick={() => setSelectedId(m.id)}
                className={`min-w-[82vw] sm:min-w-[310px] md:min-w-0 snap-start surface-card surface-card-interactive rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 cursor-pointer ${
                  isSelected
                    ? "border-blue-600 ring-2 ring-blue-600/20"
                    : ""
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedId(m.id)}
                      className="text-left text-sm font-bold tracking-tight hover:text-blue-600 dark:hover:text-sky-300 transition-colors"
                    >
                      {m.name}
                    </button>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Đang dùng
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {m.description}
                  </p>
                  <p className="text-[11px] text-blue-700 dark:text-sky-300 font-semibold">
                    Phù hợp: {METHOD_AUDIENCE[m.code] ?? "Cá nhân & gia đình"}
                  </p>
                </div>

                <div className="space-y-3 pt-3 border-t border-[var(--border-subtle)]">
                  <div className="flex h-2 w-full rounded-full overflow-hidden bg-[var(--bg-subtle)]">
                    {m.buckets.map((b) => (
                      <div
                        key={b.id}
                        style={{
                          width: `${b.percentage}%`,
                          backgroundColor: b.color,
                        }}
                        title={`${b.name}: ${b.percentage}%`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">
                      {m.buckets.length} hũ · {isSelected ? "Đang xem" : "Chạm xem"}
                    </span>
                    <button
                      type="button"
                      disabled={saving || isActive}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleActivateMethod(m);
                      }}
                      className={`min-h-[38px] text-xs font-semibold px-3.5 py-1.5 rounded-xl active:scale-95 transition-all duration-150 ${
                        isActive
                          ? "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                          : "bg-gradient-to-r from-teal-600 to-sky-600 text-white shadow-sm"
                      }`}
                    >
                      {isActive ? "Đang áp dụng" : "Áp dụng"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Simulator + Custom Editor */}
      {selectedMethod && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-5">
          {/* Salary Simulator */}
          <section
            aria-label="Công cụ mô phỏng chia tiền"
            className="lg:col-span-2 surface-card rounded-3xl p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <span className="h-9 w-9 rounded-xl bg-blue-600/12 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Calculator className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold tracking-tight">
                  Mô phỏng chia thu nhập
                </h2>
                <p className="text-xs text-[var(--text-muted)] truncate">
                  {selectedMethod.name}
                </p>
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label htmlFor="sim-salary" className="text-xs font-semibold">
                  Thu nhập giả định
                </label>
                <span className="text-xs font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                  {formatVND(simSalary)}
                </span>
              </div>
              <input
                id="sim-salary"
                type="text"
                value={simInput}
                onChange={(e) => setSimInput(e.target.value)}
                placeholder="VD: 15tr, 25000000"
                className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 text-base sm:text-sm font-semibold tabular-nums"
              />
              <div className="grid grid-cols-4 gap-2 mt-2">
                {["10tr", "15tr", "25tr", "40tr"].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setSimInput(val)}
                    className={`min-h-[38px] text-xs font-semibold px-2 py-1.5 rounded-xl border active:scale-95 transition-all ${
                      simInput === val
                        ? "border-blue-600 bg-blue-600/12 text-blue-700 dark:text-blue-300"
                        : "border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {simBreakdown.map((item) => (
                <div
                  key={item.bucketId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: item.color ?? "#2563EB" }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">
                        {item.bucketName}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        {item.percentage}%
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                    {formatVND(item.amount)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Method Details / Custom Editor */}
          <section
            aria-label="Chi tiết và chỉnh sửa hũ"
            className="lg:col-span-3 surface-card rounded-3xl p-4 sm:p-5 space-y-4"
          >
            {selectedMethod.code === "CUSTOM" ? (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span className="h-9 w-9 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-sm sm:text-base font-bold tracking-tight">
                        Thiết kế Hũ Tùy chỉnh
                      </h2>
                      <p className="text-xs text-[var(--text-muted)]">
                        Kéo thanh trượt đặt % (tổng = 100%)
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomBuckets((prev) => [
                        ...prev,
                        {
                          name: `Hũ mới ${prev.length + 1}`,
                          code: `C_NEW_${prev.length + 1}`,
                          percentage: 0,
                          bucketType: "DISCRETIONARY",
                          color:
                            BUCKET_COLORS[prev.length % BUCKET_COLORS.length],
                          icon: "Wallet",
                        },
                      ])
                    }
                    className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] active:scale-95 transition-all"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Thêm hũ</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {customBuckets.map((b, idx) => (
                    <div
                      key={`${b.code}-${idx}`}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5 space-y-3"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label={`Màu sắc cho ${b.name}`}
                          value={b.color}
                          onChange={(e) =>
                            setCustomBuckets((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, color: e.target.value } : item
                              )
                            )
                          }
                          className="h-10 w-10 rounded-lg border border-[var(--border-subtle)] cursor-pointer bg-transparent shrink-0"
                        />
                        <input
                          type="text"
                          aria-label="Tên hũ"
                          value={b.name}
                          onChange={(e) =>
                            setCustomBuckets((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, name: e.target.value } : item
                              )
                            )
                          }
                          className="flex-1 min-w-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm font-semibold"
                        />
                        {customBuckets.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCustomBuckets((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            aria-label={`Xóa hũ ${b.name}`}
                            className="h-10 w-10 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 shrink-0 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      <select
                        aria-label="Nhóm chức năng của hũ"
                        value={b.bucketType}
                        onChange={(e) =>
                          setCustomBuckets((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, bucketType: e.target.value }
                                : item
                            )
                          )
                        }
                        className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium"
                      >
                        <option value="ESSENTIAL">Thiết yếu (Essential)</option>
                        <option value="DISCRETIONARY">Hưởng thụ (Wants)</option>
                        <option value="SAVINGS">Tiết kiệm (Savings)</option>
                        <option value="INVESTMENT">Đầu tư (Investment)</option>
                        <option value="GIVE">Cho đi (Give)</option>
                      </select>

                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          aria-label={`Thanh trượt tỷ lệ ${b.name}`}
                          value={b.percentage}
                          onChange={(e) =>
                            setCustomBuckets((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, percentage: Number(e.target.value) }
                                  : item
                              )
                            )
                          }
                          className="flex-1 cursor-pointer"
                        />
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={100}
                            aria-label={`Nhập phần trăm ${b.name}`}
                            value={b.percentage}
                            onChange={(e) =>
                              setCustomBuckets((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        percentage: Math.max(
                                          0,
                                          Math.min(100, Number(e.target.value) || 0)
                                        ),
                                      }
                                    : item
                                )
                              )
                            }
                            className="w-16 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1.5 text-sm sm:text-xs text-right font-bold tabular-nums"
                          />
                          <span className="text-xs font-semibold">%</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2 text-sm">
                    {!customValidation.valid && (
                      <AlertCircle
                        className="h-4 w-4 text-rose-500"
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-[var(--text-secondary)]">
                      Tổng tỷ lệ:
                    </span>
                    <strong
                      className={`tabular-nums ${
                        customValidation.valid
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {customBuckets.reduce((s, b) => s + b.percentage, 0)}% / 100%
                    </strong>
                  </div>

                  <button
                    type="button"
                    disabled={!customValidation.valid || saving}
                    onClick={handleSaveCustom}
                    className="min-h-[46px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-sm font-semibold active:scale-[0.98] transition-all disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {saving ? "Đang lưu..." : "Lưu & Áp dụng Tùy chỉnh"}
                    </span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2.5">
                  <span className="h-9 w-9 rounded-xl bg-blue-600/12 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Layers className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold tracking-tight">
                      Cấu trúc {selectedMethod.name}
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      {selectedMethod.description}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {selectedMethod.buckets.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="h-3.5 w-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: b.color }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold truncate">{b.name}</p>
                          <p className="text-xs text-[var(--text-muted)] truncate">
                            Mã: {b.code} · {b.bucketType}
                          </p>
                        </div>
                      </div>
                      <span className="text-base font-bold tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                        {b.percentage}%
                      </span>
                    </div>
                  ))}
                </div>

                {selectedMethod.id !== activeMethodId && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleActivateMethod(selectedMethod)}
                      className="min-h-[46px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-500 hover:to-sky-500 text-white shadow-md shadow-teal-600/25 text-sm font-semibold active:scale-[0.98] transition-all"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Kích hoạt {selectedMethod.name} ngay</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
