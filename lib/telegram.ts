import { prisma } from "./prisma";
import { recalculateMonthFinance } from "./finance-sync";
import { formatVND, getMonthKey, getVietnamDateParts } from "./format";
import { decryptSecret } from "./auth";

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  htmlText: string
): Promise<{ ok: boolean; error?: string }> {
  const token = (decryptSecret(botToken) ?? "").trim();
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
  dueCardsCount: number;
  alertsCount: number;
}> {
  const monthKey = getMonthKey();
  const sync = await recalculateMonthFinance(monthKey, userId);
  const [bills, activeDebts] = await Promise.all([
    prisma.recurringBill.findMany({
      where: { userId, isActive: true },
      orderBy: { dayOfMonth: "asc" },
    }),
    prisma.debtRecord.findMany({
      where: { userId, status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const todayDay = getVietnamDateParts().day;
  const dueSoon = bills.filter(
    (b) =>
      b.lastPaidMonth !== monthKey &&
      b.dayOfMonth - todayDay >= -1 &&
      b.dayOfMonth - todayDay <= 3
  );

  const dueCards = activeDebts.filter((d) => {
    const dueMatch =
      d.dueDay != null && d.dueDay - todayDay >= -1 && d.dueDay - todayDay <= 3;
    const stmtMatch =
      d.statementDay != null &&
      d.statementDay - todayDay >= 0 &&
      d.statementDay - todayDay <= 2;
    return dueMatch || stmtMatch;
  });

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

  if (dueCards.length > 0) {
    lines.push(``, `<b>💳 Thẻ tín dụng / Công nợ sắp đến hạn (${dueCards.length}):</b>`);
    for (const d of dueCards) {
      const notes: string[] = [];
      if (d.statementDay != null && d.statementDay - todayDay >= 0 && d.statementDay - todayDay <= 2) {
        notes.push(`sao kê ngày ${d.statementDay}`);
      }
      if (d.dueDay != null && d.dueDay - todayDay >= -1 && d.dueDay - todayDay <= 3) {
        notes.push(`hạn trả ngày ${d.dueDay}`);
      }
      lines.push(
        `  - ${escapeHtml(d.title)}: <b>${formatVND(d.remainingAmount)}</b> (${notes.join(", ")})`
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
    dueCardsCount: dueCards.length,
    alertsCount: urgentAlerts.length,
  };
}
