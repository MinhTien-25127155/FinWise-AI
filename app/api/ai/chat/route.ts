import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveUserId } from "@/lib/auth";
import { recalculateMonthFinance } from "@/lib/finance-sync";
import { adviseWithAI } from "@/lib/ai-service";
import { getMonthKey } from "@/lib/format";

export async function GET() {
  try {
    const userId = await getActiveUserId();
    const messages = await prisma.chatMessage.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      take: 100,
    });
    return NextResponse.json({ messages });
  } catch (error) {
    console.error("GET /api/ai/chat error:", error);
    return NextResponse.json(
      { error: "Không thể tải lịch sử trò chuyện." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getActiveUserId();
    const body = await request.json();
    const question = String(body.question || "").trim();
    const monthKey = String(body.monthKey || getMonthKey());

    if (!question) {
      return NextResponse.json(
        { error: "Vui lòng nhập câu hỏi cho Trợ lý AI." },
        { status: 400 }
      );
    }

    const sync = await recalculateMonthFinance(monthKey, userId);

    const catMap = new Map<string, number>();
    for (const tx of sync.monthTransactions) {
      if (tx.type !== "EXPENSE") continue;
      const name = tx.category?.name ?? "Chi tiêu khác";
      catMap.set(name, (catMap.get(name) ?? 0) + tx.amount);
    }
    const topCategories = Array.from(catMap.entries())
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    const context = {
      monthKey,
      userName: sync.profile.name,
      activeMethodName: sync.activeMethod.name,
      totalIncome: sync.totalIncome,
      totalExpense: sync.totalExpense,
      netSavings: sync.evaluation.netSavings,
      actualSavingsRate: sync.evaluation.actualSavingsRate,
      targetSavingsPercent: sync.evaluation.targetSavingsPercent,
      savingsGap: sync.evaluation.savingsGap,
      dailyCutNeeded: sync.evaluation.dailyCutNeeded,
      dailySafeToSpend: sync.evaluation.dailySafeToSpend,
      remainingDays: sync.evaluation.remainingDays,
      healthScore: {
        totalScore: sync.evaluation.healthScore.totalScore,
        grade: sync.evaluation.healthScore.grade,
        optimizationSuggestion: sync.evaluation.healthScore.optimizationSuggestion,
      },
      buckets: sync.activeMethod.buckets.map((b) => ({
        name: b.name,
        percentage: b.percentage,
        bucketType: b.bucketType,
        allocatedAmount: b.allocatedAmount,
        spentAmount: b.spentAmount,
      })),
      topCategories,
      alerts: sync.alerts.map((a) => ({
        severity: a.severity,
        title: a.title,
        message: a.message,
      })),
    };

    const recentMessages = await prisma.chatMessage.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 8,
    });
    const history = recentMessages
      .reverse()
      .map((m) => ({
        role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
        content: m.content,
      }));

    const result = await adviseWithAI(
      question,
      context,
      sync.profile.geminiApiKey,
      history
    );

    // Persist both user message & AI reply to SQLite
    const [savedUserMsg, savedAiMsg] = await prisma.$transaction([
      prisma.chatMessage.create({
        data: { userId, role: "user", content: question },
      }),
      prisma.chatMessage.create({
        data: {
          userId,
          role: "assistant",
          content: result.reply,
          mode: result.mode,
        },
      }),
    ]);

    return NextResponse.json({
      ...result,
      userMessage: savedUserMsg,
      assistantMessage: savedAiMsg,
      healthScore: sync.evaluation.healthScore,
    });
  } catch (error) {
    console.error("POST /api/ai/chat error:", error);
    return NextResponse.json(
      { error: "Không thể kết nối Trợ lý AI." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const userId = await getActiveUserId();
    await prisma.chatMessage.deleteMany({ where: { userId } });
    return NextResponse.json({ cleared: true });
  } catch (error) {
    console.error("DELETE /api/ai/chat error:", error);
    return NextResponse.json(
      { error: "Không thể xóa lịch sử trò chuyện." },
      { status: 500 }
    );
  }
}
