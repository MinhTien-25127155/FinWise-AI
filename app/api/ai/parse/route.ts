import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/finance-sync";
import { parseTransactionsWithAI } from "@/lib/ai-service";
import { matchLearnedRule } from "@/lib/category-learner";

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
    const result = await parseTransactionsWithAI(
      text,
      categories,
      buckets,
      profile.geminiApiKey
    );

    if (learnedRules.length > 0 && Array.isArray(result.items)) {
      const catMap = new Map(categories.map((c) => [c.id, c]));
      const bucketMap = new Map(buckets.map((b) => [b.id, b]));
      result.items = result.items.map((item) => {
        if (item.type !== "EXPENSE") return item;
        const rule = matchLearnedRule(item.description, learnedRules);
        if (!rule) return item;
        const cat = rule.categoryId ? catMap.get(rule.categoryId) : undefined;
        const bucket = rule.bucketId ? bucketMap.get(rule.bucketId) : undefined;
        return {
          ...item,
          categoryId: cat?.id ?? item.categoryId,
          categoryName: cat?.name ?? item.categoryName,
          bucketId: bucket?.id ?? item.bucketId,
          bucketName: bucket?.name ?? item.bucketName,
        };
      });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/ai/parse error:", error);
    return NextResponse.json(
      { error: "Không thể phân tích câu nhập liệu." },
      { status: 500 }
    );
  }
}
