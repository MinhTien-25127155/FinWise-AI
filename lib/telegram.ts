import { prisma } from "./prisma";
import { recalculateMonthFinance } from "./finance-sync";
import { formatVND, getMonthKey } from "./format";

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  htmlText: string
): Promise<{ ok: boolean; error?: string }> {
  const token = botToken.trim();
  const chat = chatId.trim();
  if (!token || !chat) {
    return { ok: false, error: "Thiếu Bot Token hoặc Chat ID." };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chat,
        text: htmlText,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.description || "Telegram API từ chối gửi tin nhắn.",
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Lỗi kết nối Telegram API.",
    };
  }
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function buildTelegramDigestMessage(userId: string): Promise<{
  text: string;
  dueBillsCount: number;
  alertsCount: number;
}> {
  const monthKey = getMonthKey();
  const sync = await recalculateMonthFinance(monthKey, userId);
  const bills = await prisma.recurringBill.findMany({
    where: { userId, isActive: true },
    orderBy: { dayOfMonth: "asc" },
  });

  const todayDay = new Date().getDate();
  const dueSoon = bills.filter(
    (b) =>
      b.lastPaidMonth !== monthKey &&
      b.dayOfMonth - todayDay >= -1 &&
      b.dayOfMonth - todayDay <= 3
  );

  const lines: string[] = [
    `<b>FinWise AI — Bản tin Tài chính (${monthKey})</b>`,
    `Xin chào <b>${escapeHtml(sync.profile.name)}</b> 👋`,
    ``,
    `• Thu nhập: <b>${formatVND(sync.totalIncome)}</b>`,
    `• Chi tiêu: <b>${formatVND(sync.totalExpense)}</b>`,
    `• Số dư ròng: <b>${formatVND(sync.evaluation.netSavings)}</b> (${sync.evaluation.actualSavingsRate}% / mục tiêu ${sync.evaluation.targetSavingsPercent}%)`,
    `• Hạn mức an toàn/ngày: <b>${formatVND(sync.evaluation.dailySafeToSpend)}</b> (còn ${sync.evaluation.remainingDays} ngày)`,
    `• Điểm sức khỏe tài chính: <b>${sync.evaluation.healthScore.totalScore}/100 (${escapeHtml(sync.evaluation.healthScore.grade)})</b>`,
  ];

  if (dueSoon.length > 0) {
    lines.push(``, `<b>⏰ Hóa đơn định kỳ sắp đến hạn (${dueSoon.length}):</b>`);
    for (const b of dueSoon) {
      lines.push(
        `  - ${escapeHtml(b.name)}: <b>${formatVND(b.amount)}</b> (ngày ${b.dayOfMonth})`
      );
    }
  }

  const urgentAlerts = sync.alerts
    .filter((a) => a.severity === "CRITICAL" || a.severity === "DANGER")
    .slice(0, 3);
  if (urgentAlerts.length > 0) {
    lines.push(``, `<b>⚠️ Cảnh báo cần lưu ý (${urgentAlerts.length}):</b>`);
    for (const a of urgentAlerts) {
      lines.push(`  - ${escapeHtml(a.title)}`);
    }
  }

  return {
    text: lines.join("\n"),
    dueBillsCount: dueSoon.length,
    alertsCount: urgentAlerts.length,
  };
}
