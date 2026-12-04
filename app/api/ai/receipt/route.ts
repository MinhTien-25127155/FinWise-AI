import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/finance-sync";
import { scanReceiptWithAI } from "@/lib/ai-service";
import { matchLearnedRule } from "@/lib/category-learner";

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    let imageBase64 = "";
    let mimeType = "image/jpeg";
    let fileName = "hoa-don.jpg";

    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      if (file) {
        fileName = file.name;
        mimeType = file.type || "image/jpeg";
        const arrayBuf = await file.arrayBuffer();
        imageBase64 = Buffer.from(arrayBuf).toString("base64");
      }
    } else {
      const body = await request.json();
      imageBase64 = String(body.imageBase64 || "");
      mimeType = String(body.mimeType || "image/jpeg");
      fileName = String(body.fileName || "hoa-don.jpg");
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
    const result = await scanReceiptWithAI(
      imageBase64,
      mimeType,
      fileName,
      categories,
      buckets,
      profile.geminiApiKey
    );

    if (learnedRules.length > 0 && result.item && result.item.type === "EXPENSE") {
      const rule = matchLearnedRule(result.item.description, learnedRules);
      if (rule) {
        const cat = rule.categoryId
          ? categories.find((c) => c.id === rule.categoryId)
          : undefined;
        const bucket = rule.bucketId
          ? buckets.find((b) => b.id === rule.bucketId)
          : undefined;
        result.item = {
          ...result.item,
          categoryId: cat?.id ?? result.item.categoryId,
          categoryName: cat?.name ?? result.item.categoryName,
          bucketId: bucket?.id ?? result.item.bucketId,
          bucketName: bucket?.name ?? result.item.bucketName,
        };
      }
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/ai/receipt error:", error);
    return NextResponse.json(
      { error: "Không thể xử lý ảnh hóa đơn." },
      { status: 500 }
    );
  }
}
