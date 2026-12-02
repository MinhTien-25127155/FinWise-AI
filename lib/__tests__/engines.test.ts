import test from "node:test";
import assert from "node:assert/strict";
import { parseVietnameseAmount, formatVND } from "../format";
import {
  calculateAllocation,
  validatePercentages,
  resolveBucketForCategory,
} from "../allocation-engine";
import { evaluateAlerts } from "../alert-engine";
import { parseVietnameseTransactionsLocal } from "../ai-service";

test("parseVietnameseAmount parses k, tr, m, compound, and formatted VND", () => {
  assert.equal(parseVietnameseAmount("50k"), 50_000);
  assert.equal(parseVietnameseAmount("1.5tr"), 1_500_000);
  assert.equal(parseVietnameseAmount("1,5tr"), 1_500_000);
  assert.equal(parseVietnameseAmount("1tr2"), 1_200_000);
  assert.equal(parseVietnameseAmount("2m"), 2_000_000);
  assert.equal(parseVietnameseAmount("250.000"), 250_000);
  assert.equal(formatVND(1500000).replace(/\u00a0/g, " "), "1.500.000 ₫");
});

test("calculateAllocation preserves exact total with zero rounding drift", () => {
  const buckets = [
    { id: "b1", name: "Thiết yếu", code: "NEC", percentage: 55, bucketType: "ESSENTIAL" },
    { id: "b2", name: "Tiết kiệm", code: "LTSS", percentage: 10, bucketType: "SAVINGS" },
    { id: "b3", name: "Giáo dục", code: "EDU", percentage: 10, bucketType: "DISCRETIONARY" },
    { id: "b4", name: "Hưởng thụ", code: "PLAY", percentage: 10, bucketType: "DISCRETIONARY" },
    { id: "b5", name: "Tự do TC", code: "FFA", percentage: 10, bucketType: "INVESTMENT" },
    { id: "b6", name: "Cho đi", code: "GIVE", percentage: 5, bucketType: "GIVE" },
  ];

  const oddAmount = 10_000_003;
  const result = calculateAllocation(oddAmount, buckets);
  const sum = result.reduce((acc, item) => acc + item.amount, 0);
  assert.equal(sum, oddAmount);

  const evenAmount = 10_000_000;
  const evenResult = calculateAllocation(evenAmount, buckets);
  assert.equal(evenResult[0].amount, 5_500_000);
  assert.equal(evenResult[5].amount, 500_000);
});

test("validatePercentages enforces sum equals 100%", () => {
  assert.equal(validatePercentages([{ percentage: 50 }, { percentage: 30 }, { percentage: 20 }]).valid, true);
  assert.equal(validatePercentages([{ percentage: 50 }, { percentage: 30 }]).valid, false);
  assert.equal(validatePercentages([{ percentage: -10 }, { percentage: 110 }]).valid, false);
});

test("parseVietnameseTransactionsLocal parses multi-clause Vietnamese sentences", () => {
  const categories = [
    { id: "c-inc", name: "Freelance & Thưởng", type: "INCOME", targetBucketType: "SAVINGS" },
    { id: "c-sal", name: "Lương chính", type: "INCOME", targetBucketType: "SAVINGS" },
    { id: "c-food", name: "Ăn uống", type: "EXPENSE", targetBucketType: "ESSENTIAL" },
    { id: "c-move", name: "Di chuyển", type: "EXPENSE", targetBucketType: "ESSENTIAL" },
    { id: "c-shop", name: "Mua sắm", type: "EXPENSE", targetBucketType: "DISCRETIONARY" },
  ];
  const buckets = [
    { id: "b-needs", name: "Nhu cầu thiết yếu", code: "NEEDS", percentage: 50, bucketType: "ESSENTIAL", allocatedAmount: 0, spentAmount: 0 },
    { id: "b-wants", name: "Mong muốn & Hưởng thụ", code: "WANTS", percentage: 30, bucketType: "DISCRETIONARY", allocatedAmount: 0, spentAmount: 0 },
    { id: "b-save", name: "Tiết kiệm & Đầu tư", code: "SAVINGS", percentage: 20, bucketType: "SAVINGS", allocatedAmount: 0, spentAmount: 0 },
  ];

  const parsed1 = parseVietnameseTransactionsLocal(
    "Sáng ăn bún bò 50k, đổ xăng 120k, chiều nhận tiền freelance 3.5tr",
    categories,
    buckets
  );
  assert.equal(parsed1.length, 3);
  assert.equal(parsed1[0].type, "EXPENSE");
  assert.equal(parsed1[0].amount, 50_000);
  assert.equal(parsed1[1].type, "EXPENSE");
  assert.equal(parsed1[1].amount, 120_000);
  assert.equal(parsed1[2].type, "INCOME");
  assert.equal(parsed1[2].amount, 3_500_000);

  const parsed2 = parseVietnameseTransactionsLocal(
    "Trưa ăn cơm tấm 45k, mua tai nghe 1.2tr",
    categories,
    buckets
  );
  assert.equal(parsed2.length, 2);
  assert.equal(parsed2[0].amount, 45_000);
  assert.equal(parsed2[1].amount, 1_200_000);
  assert.equal(parsed2[1].bucketId, "b-wants");
});

test("evaluateAlerts detects overspending threshold, burn rate, under-saving, and savings gap", () => {
  // Simulate day 10 of a 30-day month (~33.3% month elapsed)
  // Wants bucket spent 62% -> Burn Rate Index = 62 / 33.3 = 1.86 > 1.25
  // Total Income = 20,000,000, Total Expense = 17,800,000 -> Net Savings = 2,200,000 (11% vs 20% target = 4,000,000) -> Gap = 1,800,000
  const result = evaluateAlerts({
    monthKey: "2026-11",
    asOfDate: new Date(2026, 10, 10, 12, 0, 0),
    totalIncome: 20_000_000,
    totalExpense: 17_800_000,
    minSavingsRatePercent: 20,
    buckets: [
      {
        id: "b-needs",
        name: "Nhu cầu thiết yếu",
        code: "NEEDS",
        percentage: 50,
        bucketType: "ESSENTIAL",
        allocatedAmount: 10_000_000,
        spentAmount: 9_600_000, // 96% -> DANGER
      },
      {
        id: "b-wants",
        name: "Hưởng thụ",
        code: "WANTS",
        percentage: 30,
        bucketType: "DISCRETIONARY",
        allocatedAmount: 6_000_000,
        spentAmount: 6_450_000, // 107.5% -> CRITICAL + BURN_RATE
      },
      {
        id: "b-sav",
        name: "Tiết kiệm",
        code: "SAVINGS",
        percentage: 20,
        bucketType: "SAVINGS",
        allocatedAmount: 4_000_000,
        spentAmount: 1_750_000, // Spending from savings -> SAVINGS_BREACH
      },
    ],
    transactions: [
      {
        id: "tx1",
        amount: 1_750_000,
        type: "EXPENSE",
        description: "Rút tiết kiệm tiêu xài",
        date: new Date(2026, 10, 9),
        bucketId: "b-sav",
        bucketType: "SAVINGS",
      },
    ],
  });

  assert.equal(result.actualSavingsRate, 11);
  assert.equal(result.savingsGap, 1_800_000);
  assert.ok(result.alerts.some((a) => a.type === "OVERSPEND_THRESHOLD" && a.severity === "CRITICAL"));
  assert.ok(result.alerts.some((a) => a.type === "OVERSPEND_THRESHOLD" && a.severity === "DANGER"));
  assert.ok(result.alerts.some((a) => a.type === "BURN_RATE"));
  assert.ok(result.alerts.some((a) => a.type === "UNDER_SAVING"));
  assert.ok(result.alerts.some((a) => a.type === "SAVINGS_BREACH"));
  assert.ok(result.healthScore.totalScore >= 0 && result.healthScore.totalScore <= 100);
});

test("resolveBucketForCategory maps categories across different methods", () => {
  const sixJars = [
    { id: "j-nec", name: "NEC", code: "NEC", percentage: 55, bucketType: "ESSENTIAL" },
    { id: "j-edu", name: "EDU", code: "EDU", percentage: 10, bucketType: "DISCRETIONARY" },
    { id: "j-give", name: "GIVE", code: "GIVE", percentage: 5, bucketType: "GIVE" },
  ];
  const eduBucket = resolveBucketForCategory(
    { targetBucketType: "DISCRETIONARY", preferredBucketCode: "EDU" },
    sixJars
  );
  assert.equal(eduBucket?.id, "j-edu");

  const giveBucket = resolveBucketForCategory(
    { targetBucketType: "GIVE", preferredBucketCode: "GIVE" },
    sixJars
  );
  assert.equal(giveBucket?.id, "j-give");
});
