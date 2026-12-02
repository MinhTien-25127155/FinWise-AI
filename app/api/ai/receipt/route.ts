import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/finance-sync";
import { scanReceiptWithAI } from "@/lib/ai-service";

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

    const result = await scanReceiptWithAI(
      imageBase64,
      mimeType,
      fileName,
      categories,
      activeMethod?.buckets ?? [],
      profile.geminiApiKey
    );

    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/ai/receipt error:", error);
    return NextResponse.json(
      { error: "Không thể xử lý ảnh hóa đơn." },
      { status: 500 }
    );
  }
}
