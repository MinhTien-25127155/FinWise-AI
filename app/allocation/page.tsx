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
  "50_30_20": "Người đi làm thu nhập ổn định, mới bắt đầu quản lý tài chính",
  "6_JARS": "Người muốn quản trị toàn diện và cân bằng cuộc sống",
  PAY_YOURSELF_FIRST:
    "Người hay vung tay quá trán, cần khóa cứng kỷ luật tiết kiệm",
  "80_20": "Người thích sự tối giản, ít thao tác chia nhỏ",
  CUSTOM:
    "Người có hoàn cảnh đặc thù (trả nợ, nuôi con nhỏ, gom tiền mua nhà...)",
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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight">
          Phân Bổ Tiền &amp; Mô Phỏng (Allocation Lab)
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          So sánh 5 phương pháp quản lý tài chính kinh điển, mô phỏng chia lương và tùy chỉnh hũ theo hoàn cảnh riêng.
        </p>
      </div>

      {/* 5 Method Bento Cards */}
      <section aria-label="Danh sách 5 phương pháp phân bổ">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {methods.map((m) => {
            const isActive = m.id === activeMethodId;
            const isSelected = m.id === selectedMethod?.id;
            return (
              <div
                key={m.id}
                className={`surface-card surface-card-interactive rounded-[20px] p-5 flex flex-col justify-between gap-4 ${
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
                    <button
                      type="button"
                      onClick={() => setSelectedId(m.id)}
                      className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      {m.buckets.length} hũ · {isSelected ? "Đang xem" : "Mô phỏng"}
                    </button>
                    <button
                      type="button"
                      disabled={saving || isActive}
                      onClick={() => handleActivateMethod(m)}
                      className={`text-xs font-semibold px-3.5 py-1.5 rounded-xl transition-colors duration-200 ${
                        isActive
                          ? "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                          : "bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
                      }`}
                    >
                      {isActive ? "Đang áp dụng" : "Áp dụng phương pháp"}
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
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* Salary Simulator */}
          <section
            aria-label="Công cụ mô phỏng chia tiền"
            className="lg:col-span-2 surface-card rounded-[20px] p-5 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <span className="h-9 w-9 rounded-xl bg-blue-600/12 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Calculator className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold tracking-tight">
                  Mô phỏng chia thu nhập
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {selectedMethod.name}
                </p>
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label htmlFor="sim-salary" className="text-xs font-semibold">
                  Mức thu nhập giả định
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
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] px-3.5 py-2.5 text-sm font-semibold tabular-nums"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {["10tr", "15tr", "25tr", "40tr"].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setSimInput(val)}
                    className="text-xs font-semibold px-3 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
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
                  <span className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatVND(item.amount)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Method Details / Custom Editor */}
          <section
            aria-label="Chi tiết và chỉnh sửa hũ"
            className="lg:col-span-3 surface-card rounded-[20px] p-5 space-y-4"
          >
            {selectedMethod.code === "CUSTOM" ? (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span className="h-9 w-9 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <div>
                      <h2 className="text-base font-bold tracking-tight">
                        Thiết kế Hũ Tùy chỉnh (Custom Allocation)
                      </h2>
                      <p className="text-xs text-[var(--text-muted)]">
                        Thêm/xóa hũ, chọn màu và kéo thanh trượt đặt % (tổng = 100%)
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
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:bg-[var(--bg-subtle)] transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Thêm hũ mới</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {customBuckets.map((b, idx) => (
                    <div
                      key={`${b.code}-${idx}`}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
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
                          className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] cursor-pointer bg-transparent"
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
                          className="flex-1 min-w-[140px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-sm font-semibold"
                        />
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
                          className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium"
                        >
                          <option value="ESSENTIAL">Thiết yếu (Essential)</option>
                          <option value="DISCRETIONARY">Hưởng thụ (Wants)</option>
                          <option value="SAVINGS">Tiết kiệm (Savings)</option>
                          <option value="INVESTMENT">Đầu tư (Investment)</option>
                          <option value="GIVE">Cho đi (Give)</option>
                        </select>
                        {customBuckets.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCustomBuckets((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            aria-label={`Xóa hũ ${b.name}`}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>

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
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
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
                            className="w-16 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1 text-xs text-right font-bold tabular-nums"
                          />
                          <span className="text-xs font-semibold">%</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)] flex-wrap">
                  <div className="flex items-center gap-2 text-sm">
                    {!customValidation.valid && (
                      <AlertCircle
                        className="h-4 w-4 text-rose-500"
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-[var(--text-secondary)]">
                      Tổng tỷ lệ hiện tại:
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
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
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
                  <div>
                    <h2 className="text-base font-bold tracking-tight">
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
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-solid)] p-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="h-3.5 w-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: b.color }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold">{b.name}</p>
                          <p className="text-xs text-[var(--text-muted)]">
                            Mã: {b.code} · Nhóm: {b.bucketType}
                          </p>
                        </div>
                      </div>
                      <span className="text-base font-bold tabular-nums text-blue-600 dark:text-blue-400">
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
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors"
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
