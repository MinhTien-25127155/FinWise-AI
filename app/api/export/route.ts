import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { getMonthBounds, getMonthKey, PAYMENT_METHOD_LABELS } from "@/lib/format";

function escapeCsvCell(value: string): string {
  // Prevent Excel/Sheets CSV formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  const safe = neutralized.replace(/"/g, '""');
  return `"${safe}"`;
}

export async function GET(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const { searchParams } = new URL(request.url);
    const monthKey = searchParams.get("month") || getMonthKey();
    const { start, end } = getMonthBounds(monthKey);

    const transactions = await prisma.transaction.findMany({
      where:
        monthKey === "all"
          ? { userId }
          : { userId, date: { gte: start, lte: end } },
      include: {
        category: true,
        bucket: true,
        toBucket: true,
      },
      orderBy: [{ date: "desc" }],
    });

    const header = [
      "Ngày",
      "Loại giao dịch",
      "Mô tả",
      "Số tiền (VNĐ)",
      "Danh mục",
      "Hũ tài chính",
      "Phương thức thanh toán",
      "Ghi chú",
    ];

    const typeLabels: Record<string, string> = {
      INCOME: "Thu nhập",
      EXPENSE: "Chi tiêu",
      TRANSFER: "Chuyển quỹ",
    };

    const rows = transactions.map((tx) => {
      const dateStr = new Date(tx.date).toLocaleDateString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
      });
      const typeLabel = typeLabels[tx.type] ?? tx.type;
      const bucketName =
        tx.type === "TRANSFER"
          ? `${tx.bucket?.name ?? ""} -> ${tx.toBucket?.name ?? ""}`
          : tx.bucket?.name ?? (tx.type === "INCOME" ? "Đã phân bổ theo quy tắc" : "");
      return [
        escapeCsvCell(dateStr),
        escapeCsvCell(typeLabel),
        escapeCsvCell(tx.description),
        String(Math.round(tx.amount)),
        escapeCsvCell(tx.category?.name ?? ""),
        escapeCsvCell(bucketName),
        escapeCsvCell(PAYMENT_METHOD_LABELS[tx.paymentMethod] ?? tx.paymentMethod),
        escapeCsvCell(tx.note ?? ""),
      ].join(",");
    });

    // UTF-8 BOM for Vietnamese Excel compatibility
    const csvContent = "\uFEFF" + [header.map(escapeCsvCell).join(","), ...rows].join("\r\n");

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="finwise-bao-cao-${monthKey}.csv"`,
      },
    });
  } catch (error) {
    console.error("GET /api/export error:", error);
    return NextResponse.json(
      { error: "Không thể xuất file báo cáo CSV." },
      { status: 500 }
    );
  }
}
