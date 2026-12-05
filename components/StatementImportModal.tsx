"use client";

import React, { useState } from "react";
import {
  FileSpreadsheet,
  Upload,
  AlertTriangle,
  Check,
  Loader2,
} from "lucide-react";
import { ModalDialog } from "./ModalDialog";
import { formatCompactVND, formatVND } from "@/lib/format";
import { useToast } from "./ToastProvider";
import type { ImportedRowDraft, StatementImportPreview } from "@/lib/statement-import";

interface StatementImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

export function StatementImportModal({
  open,
  onClose,
  onImported,
}: StatementImportModalProps) {
  const { pushToast } = useToast();
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [preview, setPreview] = useState<StatementImportPreview | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setError(null);
    setPreview(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/import", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể đọc tệp sao kê.");
        return;
      }
      const prev: StatementImportPreview = data.preview;
      setPreview(prev);
      setSelectedIdx(
        new Set(prev.rows.filter((r) => !r.isDuplicate).map((r) => r.rowIndex))
      );
    } catch {
      setError("Lỗi kết nối khi phân tích tệp sao kê.");
    } finally {
      setParsing(false);
    }
  };

  const toggleRow = (rowIndex: number) => {
    setSelectedIdx((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) next.delete(rowIndex);
      else next.add(rowIndex);
      return next;
    });
  };

  const handleCommit = async () => {
    if (!preview) return;
    const chosen: ImportedRowDraft[] = preview.rows.filter((r) =>
      selectedIdx.has(r.rowIndex)
    );
    if (chosen.length === 0) return;

    setImporting(true);
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: chosen }),
      });
      const data = await res.json();
      if (res.ok) {
        pushToast({
          tone: "success",
          title: `Đã nhập thành công ${data.importedCount} giao dịch từ sao kê!`,
          description:
            data.skippedDuplicates > 0
              ? `Đã tự động bỏ qua ${data.skippedDuplicates} giao dịch trùng lặp.`
              : undefined,
        });
        setPreview(null);
        onImported();
        onClose();
      } else {
        setError(data.error || "Không thể nhập giao dịch.");
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Import Sao kê Ngân hàng / MoMo (.CSV / .XLSX)"
      subtitle="Tự động phân loại hàng loạt giao dịch và phát hiện các khoản trừ tiền định kỳ (Subscription Leaks)"
      maxWidth="780px"
    >
      <div className="space-y-4">
        <label
          htmlFor="stmt-upload"
          className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/50 p-6 text-center cursor-pointer hover:border-blue-600 transition-colors"
        >
          {parsing ? (
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" aria-hidden="true" />
          ) : (
            <Upload className="h-8 w-8 text-blue-600" aria-hidden="true" />
          )}
          <span className="text-sm font-semibold">
            {parsing
              ? "Đang phân tích sao kê & quét Subscription Leaks..."
              : "Chọn tệp sao kê (.csv, .xlsx, .xls)"}
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            Hỗ trợ cột Ngày, Nội dung/Mô tả, Ghi nợ/Ghi có hoặc Số tiền (Vietcombank, Techcombank, MB, MoMo...)
          </span>
          <input
            id="stmt-upload"
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFile}
            className="sr-only"
          />
        </label>

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        {preview && (
          <div className="space-y-3.5">
            {/* Summary strip */}
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 sm:p-3">
                <span className="text-[11px] sm:text-xs text-[var(--text-muted)] block">Số GD</span>
                <strong className="text-sm sm:text-base tabular-nums">{preview.rows.length}</strong>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 sm:p-3">
                <span className="text-[11px] sm:text-xs text-[var(--text-muted)] block">Tổng Thu</span>
                <strong className="text-sm sm:text-base tabular-nums text-emerald-600 dark:text-emerald-400">
                  <span className="sm:hidden">+{formatCompactVND(preview.totalIncome)}</span>
                  <span className="hidden sm:inline">+{formatVND(preview.totalIncome)}</span>
                </strong>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 sm:p-3">
                <span className="text-[11px] sm:text-xs text-[var(--text-muted)] block">Tổng Chi</span>
                <strong className="text-sm sm:text-base tabular-nums text-rose-600 dark:text-rose-400">
                  <span className="sm:hidden">-{formatCompactVND(preview.totalExpense)}</span>
                  <span className="hidden sm:inline">-{formatVND(preview.totalExpense)}</span>
                </strong>
              </div>
            </div>

            {(preview.duplicateCount ?? 0) > 0 && (
              <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-3.5 py-2.5 text-xs font-semibold text-sky-800 dark:text-sky-200">
                Phát hiện {preview.duplicateCount} giao dịch trùng với dữ liệu đã lưu — đã tự động bỏ chọn để tránh nhân đôi.
              </div>
            )}

            {/* Subscription Leak Detector Banner */}
            {preview.subscriptionLeaks.length > 0 && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Phát hiện {preview.subscriptionLeaks.length} khoản đăng ký / trừ tiền định kỳ (Subscription Leaks):
                  </span>
                </div>
                <ul className="text-xs text-[var(--text-secondary)] space-y-1 pl-6 list-disc">
                  {preview.subscriptionLeaks.map((leak) => (
                    <li key={leak.rowIndex}>
                      <strong>{leak.description}</strong> ({formatVND(leak.amount)}) — {leak.leakReason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Mobile Card List Preview */}
            <div className="sm:hidden max-h-64 overflow-y-auto space-y-2 pr-0.5">
              {preview.rows.map((r) => (
                <label
                  key={r.rowIndex}
                  className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedIdx.has(r.rowIndex)}
                    onChange={() => toggleRow(r.rowIndex)}
                    className="mt-1 h-4 w-4 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold leading-snug">{r.description}</p>
                      <span
                        className={`text-xs font-bold tabular-nums shrink-0 ${
                          r.type === "INCOME"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {r.type === "INCOME" ? "+" : "-"}
                        {formatVND(r.amount)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {r.date} · {r.categoryName}
                      {r.isSubscriptionLeak ? " · Định kỳ" : ""}
                      {r.isDuplicate ? " · Đã có trong sổ (Trùng)" : ""}
                    </p>
                  </div>
                </label>
              ))}
            </div>

            {/* Desktop Preview table */}
            <div className="hidden sm:block max-h-72 overflow-auto rounded-xl border border-[var(--border-subtle)]">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="sticky top-0 bg-[var(--bg-subtle)] text-[var(--text-muted)] font-bold">
                  <tr>
                    <th className="p-2.5 w-8">Chọn</th>
                    <th className="p-2.5">Ngày</th>
                    <th className="p-2.5">Mô tả</th>
                    <th className="p-2.5">Phân loại AI</th>
                    <th className="p-2.5 text-right">Số tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {preview.rows.map((r) => (
                    <tr key={r.rowIndex} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="p-2.5">
                        <input
                          type="checkbox"
                          checked={selectedIdx.has(r.rowIndex)}
                          onChange={() => toggleRow(r.rowIndex)}
                          aria-label={`Chọn giao dịch ${r.description}`}
                        />
                      </td>
                      <td className="p-2.5 whitespace-nowrap tabular-nums">{r.date}</td>
                      <td className="p-2.5">
                        <span className="font-semibold">{r.description}</span>
                        {r.isSubscriptionLeak && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                            Định kỳ
                          </span>
                        )}
                        {r.isDuplicate && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-800 dark:text-sky-200 text-[10px] font-bold">
                            Trùng lặp
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 whitespace-nowrap text-[var(--text-secondary)]">
                        {r.categoryName}
                      </td>
                      <td
                        className={`p-2.5 whitespace-nowrap text-right font-bold tabular-nums ${
                          r.type === "INCOME"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {r.type === "INCOME" ? "+" : "-"}
                        {formatVND(r.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                Đã chọn {selectedIdx.size}/{preview.rows.length} giao dịch
              </span>
              <div className="grid grid-cols-2 sm:flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl border border-[var(--border-strong)] text-xs font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={importing || selectedIdx.size === 0}
                  onClick={handleCommit}
                  className="min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {importing
                    ? "Đang nhập..."
                    : `Nhập (${selectedIdx.size})`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
