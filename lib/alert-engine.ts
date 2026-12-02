import { formatVND, getMonthProgress } from "./format";
import { isSavingsBucketType } from "./allocation-engine";

export interface AlertBucketSnapshot {
  id: string;
  name: string;
  code: string;
  percentage: number;
  bucketType: string;
  allocatedAmount: number;
  spentAmount: number;
}

export interface AlertTransactionSnapshot {
  id: string;
  amount: number;
  type: string; // "INCOME" | "EXPENSE" | "TRANSFER"
  description: string;
  date: Date;
  categoryId?: string | null;
  categoryName?: string | null;
  bucketId?: string | null;
  bucketType?: string | null;
  toBucketId?: string | null;
  toBucketType?: string | null;
}

export interface GeneratedAlert {
  type:
    | "OVERSPEND_THRESHOLD"
    | "BURN_RATE"
    | "ANOMALY"
    | "UNDER_SAVING"
    | "SAVINGS_BREACH"
    | "DEFICIT";
  severity: "INFO" | "WARNING" | "DANGER" | "CRITICAL";
  title: string;
  message: string;
  actionHint?: string;
  bucketId?: string | null;
}

export interface HealthScoreBreakdown {
  totalScore: number; // 0 - 100
  grade: "Xuất sắc" | "Tốt" | "Trung bình" | "Cần cải thiện" | "Nguy hiểm";
  pillars: {
    savings: { score: number; max: 35; label: string };
    discipline: { score: number; max: 30; label: string };
    burnRate: { score: number; max: 20; label: string };
    stability: { score: number; max: 15; label: string };
  };
  optimizationSuggestion: string | null;
}

export interface AlertEvaluationInput {
  monthKey: string;
  asOfDate?: Date;
  totalIncome: number;
  totalExpense: number;
  minSavingsRatePercent: number;
  buckets: AlertBucketSnapshot[];
  transactions: AlertTransactionSnapshot[];
  previousMonthCategoryTotals?: Record<string, { name: string; total: number }>;
}

export interface AlertEvaluationResult {
  alerts: GeneratedAlert[];
  netSavings: number;
  actualSavingsRate: number;
  targetSavingsPercent: number;
  targetSavingsAmount: number;
  savingsGap: number;
  dailyCutNeeded: number;
  dailySafeToSpend: number;
  remainingDays: number;
  monthTimeRatio: number;
  healthScore: HealthScoreBreakdown;
}

export function evaluateAlerts(input: AlertEvaluationInput): AlertEvaluationResult {
  const {
    monthKey,
    asOfDate = new Date(),
    totalIncome,
    totalExpense,
    minSavingsRatePercent,
    buckets,
    transactions,
    previousMonthCategoryTotals = {},
  } = input;

  const { currentDay, totalDays, remainingDays, monthTimeRatio } = getMonthProgress(
    monthKey,
    asOfDate
  );

  const alerts: GeneratedAlert[] = [];

  // Target savings % = sum of SAVINGS + INVESTMENT buckets, fallback to user profile minSavingsRatePercent
  const savingsBuckets = buckets.filter((b) => isSavingsBucketType(b.bucketType));
  const savingsBucketsPct = savingsBuckets.reduce((s, b) => s + b.percentage, 0);
  const targetSavingsPercent =
    savingsBucketsPct > 0 ? Math.round(savingsBucketsPct * 10) / 10 : minSavingsRatePercent;

  const netSavings = totalIncome - totalExpense;
  const actualSavingsRate = totalIncome > 0 ? (netSavings / totalIncome) * 100 : 0;
  const targetSavingsAmount = Math.round(totalIncome * (targetSavingsPercent / 100));
  const allocatedToSavings = savingsBuckets.reduce((s, b) => s + b.allocatedAmount, 0);

  // 1. Cashflow Deficit Alert
  if (totalExpense > totalIncome && totalExpense > 0) {
    const deficit = totalExpense - totalIncome;
    alerts.push({
      type: "DEFICIT",
      severity: "CRITICAL",
      title: "Cảnh báo Thâm hụt Dòng tiền!",
      message: `Tổng chi tiêu tháng (${formatVND(totalExpense)}) đã vượt quá tổng thu nhập (${formatVND(totalIncome)}) là ${formatVND(deficit)}.`,
      actionHint: "Ngưng ngay các khoản chi không thiết yếu và rà soát lại các hũ đang bội chi.",
    });
  }

  // 2. Bucket Threshold & Burn Rate Alerts
  let overBudgetBucketsCount = 0;
  let highBurnBucketsCount = 0;

  for (const bucket of buckets) {
    if (bucket.allocatedAmount <= 0) continue;
    const isSav = isSavingsBucketType(bucket.bucketType);
    const spendRatio = (bucket.spentAmount / bucket.allocatedAmount) * 100;

    if (!isSav) {
      if (spendRatio >= 100) {
        overBudgetBucketsCount += 1;
        const overAmount = bucket.spentAmount - bucket.allocatedAmount;
        alerts.push({
          type: "OVERSPEND_THRESHOLD",
          severity: "CRITICAL",
          bucketId: bucket.id,
          title: `Quỹ "${bucket.name}" vượt hạn mức (${Math.round(spendRatio)}%)`,
          message:
            overAmount > 0
              ? `Bạn đã chi ${formatVND(bucket.spentAmount)} / ${formatVND(bucket.allocatedAmount)} (Vượt ${formatVND(overAmount)}).`
              : `Bạn đã dùng trọn 100% hạn mức ${formatVND(bucket.allocatedAmount)} của quỹ "${bucket.name}".`,
          actionHint: `Chuyển ngân sách từ quỹ linh hoạt khác hoặc tạm ngưng chi vào "${bucket.name}".`,
        });
      } else if (spendRatio >= 95) {
        alerts.push({
          type: "OVERSPEND_THRESHOLD",
          severity: "DANGER",
          bucketId: bucket.id,
          title: `Quỹ "${bucket.name}" sắp cạn (${Math.round(spendRatio)}%)`,
          message: `Đã dùng ${formatVND(bucket.spentAmount)} / ${formatVND(bucket.allocatedAmount)}. Chỉ còn ${formatVND(bucket.allocatedAmount - bucket.spentAmount)} cho ${remainingDays} ngày cuối tháng.`,
          actionHint: `Giới hạn chi tiêu quỹ "${bucket.name}" tối đa ${formatVND(Math.floor((bucket.allocatedAmount - bucket.spentAmount) / remainingDays))}/ngày.`,
        });
      } else if (spendRatio >= 80) {
        alerts.push({
          type: "OVERSPEND_THRESHOLD",
          severity: "WARNING",
          bucketId: bucket.id,
          title: `Quỹ "${bucket.name}" chạm ngưỡng ${Math.round(spendRatio)}%`,
          message: `Bạn đã chi ${formatVND(bucket.spentAmount)} trong tổng ngân sách ${formatVND(bucket.allocatedAmount)}. Còn lại ${formatVND(bucket.allocatedAmount - bucket.spentAmount)}.`,
          actionHint: "Theo dõi sát các khoản chi tiếp theo trong hũ này.",
        });
      }
    }

    // Burn Rate Index: (Bucket Spend %) / (Month Time %)
    const burnRateIndex = monthTimeRatio > 0 ? spendRatio / monthTimeRatio : 0;
    const isStandardBurnTrigger = currentDay > 5 && burnRateIndex > 1.25 && bucket.spentAmount > 0;
    const isEarlyExtremeBurnTrigger =
      currentDay <= 5 && spendRatio >= 50 && burnRateIndex > 2.0 && !isSav;

    if (!isSav && (isStandardBurnTrigger || isEarlyExtremeBurnTrigger)) {
      highBurnBucketsCount += 1;
      const safeDaily = Math.max(
        0,
        Math.floor((bucket.allocatedAmount - bucket.spentAmount) / remainingDays)
      );
      const projectedDay = Math.min(
        totalDays,
        Math.max(currentDay, Math.round(currentDay / Math.max(0.01, spendRatio / 100)))
      );

      alerts.push({
        type: "BURN_RATE",
        severity: spendRatio >= 90 || burnRateIndex > 1.8 ? "DANGER" : "WARNING",
        bucketId: bucket.id,
        title: `Cảnh báo tốc độ tiêu tiền: ${bucket.name}`,
        message: `Mới qua ${Math.round(monthTimeRatio)}% tháng nhưng bạn đã dùng hết ${Math.round(spendRatio)}% quỹ ${bucket.name} (tốc độ ${burnRateIndex.toFixed(1)}x). Với tốc độ này, quỹ sẽ cạn vào ngày ${projectedDay}. Hạn mức an toàn còn lại chỉ còn ${formatVND(safeDaily)}/ngày.`,
        actionHint: `Giữ mức chi quỹ "${bucket.name}" dưới ${formatVND(safeDaily)}/ngày trong ${remainingDays} ngày tới.`,
      });
    }
  }

  // 3. Anomaly Detection
  const currentMonthCatTotals: Record<string, { name: string; total: number }> = {};
  let singleLargeFlagged = false;

  for (const tx of transactions) {
    if (tx.type !== "EXPENSE") continue;
    const isNonEssential =
      tx.bucketType !== "ESSENTIAL" && !isSavingsBucketType(tx.bucketType ?? "");

    if (!singleLargeFlagged && totalIncome > 0 && isNonEssential && tx.amount > totalIncome * 0.15) {
      singleLargeFlagged = true;
      const pctOfIncome = ((tx.amount / totalIncome) * 100).toFixed(1);
      alerts.push({
        type: "ANOMALY",
        severity: "WARNING",
        bucketId: tx.bucketId,
        title: "Phát hiện khoản chi lớn bất thường",
        message: `Khoản chi "${tx.description}" (${formatVND(tx.amount)}) chiếm tới ${pctOfIncome}% tổng thu nhập tháng này.`,
        actionHint: "Kiểm tra lại xem khoản chi này có làm lệch mục tiêu tiết kiệm cuối tháng không.",
      });
    }

    if (tx.categoryId) {
      if (!currentMonthCatTotals[tx.categoryId]) {
        currentMonthCatTotals[tx.categoryId] = {
          name: tx.categoryName ?? "Danh mục",
          total: 0,
        };
      }
      currentMonthCatTotals[tx.categoryId].total += tx.amount;
    }
  }

  // Category spending spike > 40% vs previous month
  for (const [catId, cur] of Object.entries(currentMonthCatTotals)) {
    const prev = previousMonthCategoryTotals[catId];
    if (prev && prev.total > 200_000 && cur.total > 500_000) {
      const increasePct = ((cur.total - prev.total) / prev.total) * 100;
      if (increasePct > 40) {
        alerts.push({
          type: "ANOMALY",
          severity: "INFO",
          title: `Chi "${cur.name}" tăng ${Math.round(increasePct)}% so với tháng trước`,
          message: `Tháng này bạn đã chi ${formatVND(cur.total)} cho "${cur.name}" (tháng trước: ${formatVND(prev.total)}).`,
          actionHint: `Rà soát lại tần suất chi cho "${cur.name}" để tránh vượt ngân sách.`,
        });
      }
    }
  }

  // 4. Savings Breach Alert (spending from Savings/Investment or transferring out of Savings to Wants/Needs)
  for (const tx of transactions) {
    if (tx.type === "EXPENSE" && tx.bucketType && isSavingsBucketType(tx.bucketType)) {
      alerts.push({
        type: "SAVINGS_BREACH",
        severity: "CRITICAL",
        bucketId: tx.bucketId,
        title: "Cảnh báo Xâm phạm Quỹ Tiết kiệm!",
        message: `Bạn vừa ghi nhận khoản chi "${tx.description}" (${formatVND(tx.amount)}) lấy trực tiếp từ hũ Tiết kiệm/Đầu tư.`,
        actionHint: "Hãy bù lại khoản này từ thu nhập tiếp theo hoặc cắt giảm hũ Hưởng thụ.",
      });
    }
    if (
      tx.type === "TRANSFER" &&
      tx.bucketType &&
      isSavingsBucketType(tx.bucketType) &&
      tx.toBucketType &&
      !isSavingsBucketType(tx.toBucketType)
    ) {
      alerts.push({
        type: "SAVINGS_BREACH",
        severity: "DANGER",
        bucketId: tx.bucketId,
        title: "Cảnh báo Rút tiền từ Quỹ Tiết kiệm!",
        message: `Bạn đã chuyển ${formatVND(tx.amount)} từ quỹ Tiết kiệm/Đầu tư sang quỹ chi tiêu ("${tx.description}").`,
        actionHint: "Hạn chế rút quỹ tích lũy cho tiêu dùng thường ngày.",
      });
    }
  }

  // 5. Under-Saving Alert (Actual Savings Rate vs Target Savings %)
  const gapFromNet = Math.max(0, targetSavingsAmount - netSavings);
  const gapFromAllocated = Math.max(0, targetSavingsAmount - allocatedToSavings);
  const savingsGap = Math.round(Math.max(gapFromNet, gapFromAllocated));
  const dailyCutNeeded = remainingDays > 0 ? Math.ceil(savingsGap / remainingDays) : savingsGap;

  if (
    totalIncome > 0 &&
    (actualSavingsRate < targetSavingsPercent || allocatedToSavings < targetSavingsAmount) &&
    savingsGap > 0
  ) {
    alerts.push({
      type: "UNDER_SAVING",
      severity: actualSavingsRate < targetSavingsPercent * 0.5 ? "CRITICAL" : "DANGER",
      title: `Tiết kiệm chưa đạt mục tiêu (${actualSavingsRate.toFixed(1)}% / ${targetSavingsPercent}%)`,
      message: `Bạn đang thiếu ${formatVND(savingsGap)} để đạt mục tiêu tiết kiệm ${targetSavingsPercent}% trên mức thu nhập ${formatVND(totalIncome)} tháng này (hiện tại mới đạt ${actualSavingsRate.toFixed(1)}%). Để kịp mục tiêu, cần giảm chi tiêu khoảng ${formatVND(dailyCutNeeded)}/ngày từ nhóm Mong muốn/Hưởng thụ trong ${remainingDays} ngày còn lại.`,
      actionHint: `Cắt giảm ${formatVND(dailyCutNeeded)}/ngày ở nhóm chi tiêu linh hoạt để đạt đủ ${formatVND(targetSavingsAmount)}.`,
    });
  }

  // Daily Safe-to-Spend (how much left to spend per day while still honoring target savings)
  const maxAllowableSpending = Math.max(0, totalIncome - targetSavingsAmount);
  const remainingSafeBudget = Math.max(0, maxAllowableSpending - totalExpense);
  const dailySafeToSpend = Math.floor(remainingSafeBudget / remainingDays);

  // Financial Health Score (0 - 100)
  const healthScore = computeHealthScore({
    totalIncome,
    totalExpense,
    actualSavingsRate,
    targetSavingsPercent,
    buckets,
    overBudgetBucketsCount,
    highBurnBucketsCount,
    hasBreach: alerts.some((a) => a.type === "SAVINGS_BREACH"),
  });

  // Sort alerts by severity priority
  const severityRank: Record<string, number> = {
    CRITICAL: 0,
    DANGER: 1,
    WARNING: 2,
    INFO: 3,
  };
  alerts.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

  return {
    alerts,
    netSavings,
    actualSavingsRate: Math.round(actualSavingsRate * 10) / 10,
    targetSavingsPercent,
    targetSavingsAmount,
    savingsGap,
    dailyCutNeeded,
    dailySafeToSpend,
    remainingDays,
    monthTimeRatio: Math.round(monthTimeRatio * 10) / 10,
    healthScore,
  };
}

function computeHealthScore(params: {
  totalIncome: number;
  totalExpense: number;
  actualSavingsRate: number;
  targetSavingsPercent: number;
  buckets: AlertBucketSnapshot[];
  overBudgetBucketsCount: number;
  highBurnBucketsCount: number;
  hasBreach: boolean;
}): HealthScoreBreakdown {
  const {
    totalIncome,
    totalExpense,
    actualSavingsRate,
    targetSavingsPercent,
    buckets,
    overBudgetBucketsCount,
    highBurnBucketsCount,
    hasBreach,
  } = params;

  // Pillar 1: Savings Rate (35 pts)
  let savingsScore = 0;
  if (totalIncome > 0) {
    const ratio = Math.max(0, actualSavingsRate) / Math.max(1, targetSavingsPercent);
    savingsScore = Math.min(35, Math.round(ratio * 35));
    if (hasBreach) savingsScore = Math.max(0, savingsScore - 8);
  }

  // Pillar 2: Bucket Discipline (30 pts)
  const nonSavingsBuckets = buckets.filter((b) => !isSavingsBucketType(b.bucketType));
  let disciplineScore = 30;
  if (nonSavingsBuckets.length > 0) {
    disciplineScore = Math.max(
      0,
      30 - overBudgetBucketsCount * 12 - (hasBreach ? 6 : 0)
    );
  }

  // Pillar 3: Burn Rate Control (20 pts)
  const burnRateScore = Math.max(0, 20 - highBurnBucketsCount * 8);

  // Pillar 4: Cashflow Stability (15 pts)
  let stabilityScore = 0;
  if (totalIncome > 0) {
    if (totalExpense <= totalIncome * 0.8) stabilityScore = 15;
    else if (totalExpense <= totalIncome) stabilityScore = 10;
    else stabilityScore = 2;
  }

  const totalScore = Math.max(
    0,
    Math.min(100, savingsScore + disciplineScore + burnRateScore + stabilityScore)
  );

  let grade: HealthScoreBreakdown["grade"] = "Trung bình";
  if (totalScore >= 85) grade = "Xuất sắc";
  else if (totalScore >= 70) grade = "Tốt";
  else if (totalScore >= 50) grade = "Trung bình";
  else if (totalScore >= 30) grade = "Cần cải thiện";
  else grade = "Nguy hiểm";

  // Check if essential expenses dominate income (> 60%)
  const essentialSpent = buckets
    .filter((b) => b.bucketType === "ESSENTIAL")
    .reduce((s, b) => s + b.spentAmount, 0);
  let optimizationSuggestion: string | null = null;
  if (totalIncome > 0 && essentialSpent / totalIncome > 0.6) {
    const essentialPct = Math.round((essentialSpent / totalIncome) * 100);
    optimizationSuggestion = `Chi tiêu Thiết yếu đang chiếm ${essentialPct}% thu nhập (cao hơn mức chuẩn 50%). Bạn nên chuyển sang phương pháp Tùy chỉnh (VD: ${Math.min(70, essentialPct)}/${Math.max(10, 80 - essentialPct)}/20) để vừa thực tế vừa bảo toàn mục tiêu tiết kiệm 20%.`;
  } else if (overBudgetBucketsCount > 0) {
    optimizationSuggestion =
      "Bạn đang vượt hạn mức ở nhóm chi tiêu linh hoạt. Hãy thử chế độ 'Trả cho mình trước (25/75)' để khóa ngay khoản tiết kiệm ngay khi nhận lương.";
  }

  return {
    totalScore,
    grade,
    pillars: {
      savings: { score: savingsScore, max: 35, label: "Tỷ lệ tiết kiệm" },
      discipline: { score: disciplineScore, max: 30, label: "Kỷ luật các hũ" },
      burnRate: { score: burnRateScore, max: 20, label: "Kiểm soát tốc độ chi" },
      stability: { score: stabilityScore, max: 15, label: "Ổn định dòng tiền" },
    },
    optimizationSuggestion,
  };
}
