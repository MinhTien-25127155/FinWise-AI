import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { getOrCreateProfile, recalculateMonthFinance } from "@/lib/finance-sync";
import { parseBankStatementBuffer } from "@/lib/statement-import";
import { calculateAllocation } from "@/lib/allocation-engine";
import { matchLearnedRule } from "@/lib/category-learner";
import { getMonthKey, getVietnamDateString } from "@/lib/format";

function buildDedupFingerprint(
  dateStr: string,
  amount: number,
  type: string,
  description: string
): string {
  const normDesc = description
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 32);
  return `${dateStr}|${Math.round(amount)}|${type}|${normDesc}`;
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const contentType = request.headers.get("content-type") || "";

    const profile = await getOrCreateProfile(userId);
    const [categories, activeMethod, learnedRules] = await Promise.all([
      prisma.category.findMany({ where: { userId } }),
      profile.activeMethodId
        ? prisma.allocationMethod.findFirst({
            where: { id: profile.activeMethodId, userId },
            include: { buckets: { orderBy: { sortOrder: "asc" } } },
          })
        : prisma.allocationMethod.findFirst({
            where: { userId, code: "50_30_20" },
            include: { buckets: { orderBy: { sortOrder: "asc" } } },
          }),
      prisma.categoryRule.findMany({ where: { userId } }),
    ]);

    const buckets = activeMethod?.buckets ?? [];

    // Preview mode (multipart/form-data file upload)
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      if (!file) {
        return NextResponse.json(
          { error: "Vui lòng chọn tệp sao kê (.csv, .xlsx, .xls)." },
          { status: 400 }
        );
      }

      const buf = Buffer.from(await file.arrayBuffer());
      const preview = parseBankStatementBuffer(buf, file.name, categories, buckets);
      if (learnedRules.length > 0 && Array.isArray(preview.rows)) {
        const catMap = new Map(categories.map((c) => [c.id, c]));
        const bucketMap = new Map(buckets.map((b) => [b.id, b]));
        preview.rows = preview.rows.map((row) => {
          if (row.type !== "EXPENSE") return row;
          const rule = matchLearnedRule(row.description, learnedRules);
          if (!rule) return row;
          const cat = rule.categoryId ? catMap.get(rule.categoryId) : undefined;
          const bucket = rule.bucketId ? bucketMap.get(rule.bucketId) : undefined;
          return {
            ...row,
            categoryId: cat?.id ?? row.categoryId,
            categoryName: cat?.name ?? row.categoryName,
            bucketId: bucket?.id ?? row.bucketId,
            bucketName: bucket?.name ?? row.bucketName,
          };
        });
      }
      // Detect duplicates against existing transactions in the statement's date span
      let duplicateCount = 0;
      if (preview.rows.length > 0) {
        const sortedDates = preview.rows.map((r) => r.date).sort();
        const minDate = new Date(`${sortedDates[0]}T00:00:00.000+07:00`);
        const maxDate = new Date(
          `${sortedDates[sortedDates.length - 1]}T23:59:59.999+07:00`
        );
        const existingTxs = await prisma.transaction.findMany({
          where: { userId, date: { gte: minDate, lte: maxDate } },
          select: { date: true, amount: true, type: true, description: true },
        });
        const existingKeys = new Set(
          existingTxs.map((tx) =>
            buildDedupFingerprint(
              getVietnamDateString(tx.date),
              tx.amount,
              tx.type,
              tx.description
            )
          )
        );
        preview.rows = preview.rows.map((row) => {
          const fp = buildDedupFingerprint(row.date, row.amount, row.type, row.description);
          const isDuplicate = existingKeys.has(fp);
          if (isDuplicate) duplicateCount += 1;
          return { ...row, isDuplicate };
        });
      }
      preview.duplicateCount = duplicateCount;
      return NextResponse.json({ preview, fileName: file.name });
    }

    // Commit mode (JSON array of approved rows)
    const body = await request.json();
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return NextResponse.json(
        { error: "Chưa chọn giao dịch nào để nhập." },
        { status: 400 }
      );
    }

    let importedCount = 0;
    let skippedDuplicates = 0;
    const skipDuplicates = body.skipDuplicates !== false;
    const affectedMonths = new Set<string>([getMonthKey()]);

    const existingKeys = new Set<string>();
    if (skipDuplicates) {
      const validDates = items
        .map((x: { date?: string }) => x.date)
        .filter((d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d))
        .map((d: string) => d.slice(0, 10))
        .sort();
      if (validDates.length > 0) {
        const existingTxs = await prisma.transaction.findMany({
          where: {
            userId,
            date: {
              gte: new Date(`${validDates[0]}T00:00:00.000+07:00`),
              lte: new Date(`${validDates[validDates.length - 1]}T23:59:59.999+07:00`),
            },
          },
          select: { date: true, amount: true, type: true, description: true },
        });
        for (const tx of existingTxs) {
          existingKeys.add(
            buildDedupFingerprint(
              getVietnamDateString(tx.date),
              tx.amount,
              tx.type,
              tx.description
            )
          );
        }
      }
    }

    for (const item of items) {
      const amount = Math.round(Number(item.amount));
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const date = item.date ? new Date(item.date) : new Date();
      const txType = item.type === "INCOME" ? "INCOME" : "EXPENSE";
      const desc = String(
        item.description || (txType === "INCOME" ? "Thu nhập sao kê" : "Chi tiêu sao kê")
      ).trim();

      const fp = buildDedupFingerprint(getVietnamDateString(date), amount, txType, desc);
      if (skipDuplicates && existingKeys.has(fp)) {
        skippedDuplicates += 1;
        continue;
      }
      existingKeys.add(fp);
      affectedMonths.add(getMonthKey(date));

      if (txType === "INCOME") {
        const allocs = calculateAllocation(amount, buckets);
        await prisma.transaction.create({
          data: {
            userId,
            amount,
            type: "INCOME",
            description: desc,
            paymentMethod: item.paymentMethod || "BANK_TRANSFER",
            date,
            categoryId: item.categoryId || null,
            isAllocated: allocs.length > 0,
            allocations:
              allocs.length > 0
                ? {
                    create: allocs.map((a) => ({
                      bucketId: a.bucketId,
                      percentage: a.percentage,
                      amount: a.amount,
                    })),
                  }
                : undefined,
          },
        });
      } else {
        await prisma.transaction.create({
          data: {
            userId,
            amount,
            type: "EXPENSE",
            description: desc,
            paymentMethod: item.paymentMethod || "BANK_TRANSFER",
            date,
            categoryId: item.categoryId || null,
            bucketId: item.bucketId || buckets[0]?.id || null,
          },
        });
      }
      importedCount += 1;
    }

    for (const m of affectedMonths) {
      await recalculateMonthFinance(m, userId);
    }

    return NextResponse.json({ importedCount, skippedDuplicates }, { status: 201 });
  } catch (error) {
    console.error("POST /api/import error:", error);
    return NextResponse.json(
      { error: "Không thể đọc hoặc nhập tệp sao kê." },
      { status: 500 }
    );
  }
}
