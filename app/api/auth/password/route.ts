// c:/Users/PC/AppForSelf/FinWise-AI/app/api/auth/password/route.ts
// TypeScript / Next.js API Route / Node / FinWise AI — Change Account Password

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getSessionUser,
  hashPassword,
  resetRateLimit,
  verifyPassword,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập lại để đổi mật khẩu." },
        { status: 401 }
      );
    }

    const rateKey = `pw-change:${session.userId}`;
    const rate = checkRateLimit(rateKey, 6, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Thử quá nhiều lần. Vui lòng đợi ${Math.ceil(rate.retryAfterSec / 60)} phút.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");

    if (!currentPassword || newPassword.length < 6) {
      return NextResponse.json(
        { error: "Mật khẩu mới cần tối thiểu 6 ký tự." },
        { status: 400 }
      );
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { error: "Mật khẩu mới phải khác mật khẩu hiện tại." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { id: session.userId } });
    if (!user) {
      return NextResponse.json(
        { error: "Không tìm thấy tài khoản." },
        { status: 404 }
      );
    }

    if (!verifyPassword(currentPassword, user.passwordHash)) {
      return NextResponse.json(
        { error: "Mật khẩu hiện tại không chính xác." },
        { status: 401 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(newPassword) },
    });

    resetRateLimit(rateKey);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/auth/password error:", error);
    return NextResponse.json(
      { error: "Không thể đổi mật khẩu lúc này." },
      { status: 500 }
    );
  }
}
