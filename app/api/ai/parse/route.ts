import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/finance-sync";
import { parseTransactionsWithAI } from "@/lib/ai-service";

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const text = String(body.text || "").trim();
    if (!text) {
      return NextResponse.json(
        { error: "Vui lòng nhập nội dung giao dịch." },
        { status: 400 }
      );
    }

    const profile = await getOrCreateProfile(userId);
    const [categories, activeMethod] = await Promise.all([
      prisma.category.findMany(),
      profile.activeMethodId
        ? prisma.allocationMethod.findUnique({
            where: { id: profile.activeMethodId },
            include: { buckets: { orderBy: { sortOrder: "asc" } } },
          })
        : prisma.allocationMethod.findFirst({
            where: { code: "50_30_20" },
            include: { buckets: { orderBy: { sortOrder: "asc" } } },
          }),
    ]);

    const result = await parseTransactionsWithAI(
      text,
      categories,
      activeMethod?.buckets ?? [],
      profile.geminiApiKey
    );

    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/ai/parse error:", error);
    return NextResponse.json(
      { error: "Không thể phân tích câu nhập liệu." },
      { status: 500 }
    );
  }
}
