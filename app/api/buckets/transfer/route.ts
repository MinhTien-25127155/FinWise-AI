import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { isSavingsBucketType } from "@/lib/allocation-engine";
import { getMonthKey } from "@/lib/format";

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const fromBucketId = String(body.fromBucketId || "");
    const toBucketId = String(body.toBucketId || "");
    const amount = Math.round(Number(body.amount));
    const description =
      String(body.description || "").trim() || "Chuyển tiền giữa các hũ";

    if (!fromBucketId || !toBucketId || fromBucketId === toBucketId) {
      return NextResponse.json(
        { error: "Vui lòng chọn 2 hũ tài chính khác nhau." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Số tiền chuyển phải lớn hơn 0." },
        { status: 400 }
      );
    }

    const [fromBucket, toBucket] = await Promise.all([
      prisma.bucket.findFirst({ where: { id: fromBucketId, method: { userId } } }),
      prisma.bucket.findFirst({ where: { id: toBucketId, method: { userId } } }),
    ]);

    if (!fromBucket || !toBucket) {
      return NextResponse.json(
        { error: "Không tìm thấy hũ nguồn hoặc hũ đích." },
        { status: 404 }
      );
    }

    const isSavingsBreach =
      isSavingsBucketType(fromBucket.bucketType) &&
      !isSavingsBucketType(toBucket.bucketType);

    const tx = await prisma.transaction.create({
      data: {
        userId,
        amount,
        type: "TRANSFER",
        description: `${description} (${fromBucket.name} → ${toBucket.name})`,
        paymentMethod: "BANK_TRANSFER",
        date: new Date(),
        bucketId: fromBucket.id,
        toBucketId: toBucket.id,
      },
    });

    const sync = await recalculateMonthFinance(getMonthKey(), userId);

    return NextResponse.json(
      {
        transaction: tx,
        isSavingsBreach,
        buckets: sync.activeMethod.buckets,
        alerts: sync.alerts,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/buckets/transfer error:", error);
    return NextResponse.json(
      { error: "Không thể chuyển tiền giữa các hũ." },
      { status: 500 }
    );
  }
}
