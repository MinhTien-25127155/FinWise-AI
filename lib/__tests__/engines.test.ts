import test from "node:test";
import assert from "node:assert/strict";
import {
  parseVietnameseAmount,
  formatVND,
  getMonthKey,
  getMonthBounds,
  getVietnamDateParts,
} from "../format";
import {
  calculateAllocation,
  validatePercentages,
  resolveBucketForCategory,
} from "../allocation-engine";
import { evaluateAlerts } from "../alert-engine";
import { parseVietnameseTransactionsLocal } from "../ai-service";
import { parseVietnameseReceiptText } from "../receipt-ocr";
import { buildEndOfMonthForecast } from "../forecast-engine";
import {
  hashPassword,
  verifyPassword,
  createSessionToken,
  verifySessionToken,
  encryptSecret,
  decryptSecret,
  checkRateLimit,
  resetRateLimit,
} from "../auth";
import { resolveWalletByIdOrMethod } from "../wallet-service";
import { extractMerchantKeyword, matchLearnedRule } from "../category-learner";
import {
  buildMonthOverMonthInsights,
  buildSpendingCalendar,
  buildTagSummary,
  normalizeTagsString,
} from "../insights-engine";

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

test("parseVietnameseReceiptText extracts exact 334,000 VND total from noisy Vietnamese receipt OCR", () => {
  const sampleOcr = `
HOA DON THANH TOAN
Ngay: 01/02/2022
Sua tuoi duong den 28,000 1 28,000
Yaourt dau 32,000 1 32,000
Lipton go 40,000 1 40,000
Tra lai vai 32,000 1 32,000
Milo Dam 35,000 1 35,000
Tong thanh tien 167,000
VAT (100%) 167,000
Tong cong 334,000
Tien khach tra 334,000
Tien thua 0
Powered by POS365.VN
  `;
  const parsed = parseVietnameseReceiptText(
    sampleOcr,
    [
      { id: "c-cafe", name: "Cafe & Giải khát", type: "EXPENSE", targetBucketType: "DISCRETIONARY" },
      { id: "c-food", name: "Ăn uống", type: "EXPENSE", targetBucketType: "ESSENTIAL" },
    ],
    [
      { id: "b-needs", name: "Nhu cầu thiết yếu", code: "NEEDS", percentage: 50, bucketType: "ESSENTIAL" },
      { id: "b-wants", name: "Mong muốn & Hưởng thụ", code: "WANTS", percentage: 30, bucketType: "DISCRETIONARY" },
    ]
  );
  assert.equal(parsed.amount, 334_000);
  assert.equal(parsed.date, "2022-02-01");
  assert.equal(parsed.categoryId, "c-cafe");
  assert.equal(parsed.bucketId, "b-wants");
  assert.equal(parsed.paymentMethod, "CASH");
});

test("parseVietnameseReceiptText ignores invoice ID, loyalty total, and .com URL while extracting 1,447,000 VND", () => {
  const noisyPosOcr = `
facebook.comtamaucspady .
BẾP 12/07/2025 16:54:45 TN: Cong Dome
HOA BON BAN HÀNG
230232362
i Khách hàng: Công
Điện thoại: 0339386156
Địa chỉ: 102 Thái Thịnh - Đồng Đa - Hà Nội
Doanh sd tích lũy: 2.035.000
Đơn giá SL cụ Thành tiền
Váy mát he - Trắng - M
500.000 1 50.000 450.000
Quần tay - Vàng - 8-
500.000 1 30.000 517.000
Áo sơ mi tay phồng - Trắng - L
Tổng tiên hàng: TY
Chibtkhdu, 1.500.000
Tong orl : 8% - 100.000

, 1.447.000 -.
447.000 (+ TiAn xxx, Bs |
  `;
  const parsed = parseVietnameseReceiptText(
    noisyPosOcr,
    [
      { id: "c-food", name: "Ăn uống", type: "EXPENSE", targetBucketType: "ESSENTIAL" },
      { id: "c-shop", name: "Mua sắm & Hưởng thụ", type: "EXPENSE", targetBucketType: "DISCRETIONARY" },
    ],
    [
      { id: "b-needs", name: "Nhu cầu thiết yếu", code: "NEEDS", percentage: 50, bucketType: "ESSENTIAL" },
      { id: "b-wants", name: "Mong muốn & Hưởng thụ", code: "WANTS", percentage: 30, bucketType: "DISCRETIONARY" },
    ]
  );
  assert.equal(parsed.amount, 1_447_000);
  assert.equal(parsed.categoryId, "c-shop");
  assert.equal(parsed.bucketId, "b-wants");
});

test("buildEndOfMonthForecast produces full month series and projection", () => {
  const result = buildEndOfMonthForecast({
    monthKey: "2026-12",
    asOfDate: new Date(2026, 11, 10),
    totalIncome: 25_000_000,
    targetSavingsPercent: 20,
    transactions: [
      { amount: 25_000_000, type: "INCOME", date: new Date(2026, 11, 1) },
      { amount: 6_000_000, type: "EXPENSE", date: new Date(2026, 11, 2), categoryId: "c1", categoryName: "Nhà ở", bucketType: "ESSENTIAL" },
      { amount: 2_000_000, type: "EXPENSE", date: new Date(2026, 11, 5), categoryId: "c2", categoryName: "Mua sắm", bucketType: "DISCRETIONARY" },
    ],
  });
  assert.equal(result.dailySeries.length, 31);
  assert.equal(result.targetSavingsAmount, 5_000_000);
  assert.equal(result.currentNetBalance, 17_000_000);
});

test("auth password hashing and signed session tokens round-trip securely", () => {
  const hashed = hashPassword("MatKhau123!");
  assert.equal(verifyPassword("MatKhau123!", hashed), true);
  assert.equal(verifyPassword("SaiMatKhau", hashed), false);

  const token = createSessionToken({ id: "u1", email: "test@finwise.vn", name: "Test" });
  const verified = verifySessionToken(token);
  assert.equal(verified?.userId, "u1");
  assert.equal(verified?.email, "test@finwise.vn");
  assert.equal(verifySessionToken(`${token}tampered`), null);
});

test("category learner extracts clean Vietnamese merchant keywords and matches longest rule", () => {
  assert.equal(
    extractMerchantKeyword("Sáng uống Highlands Coffee 55k"),
    "highlands coffee"
  );
  assert.equal(
    extractMerchantKeyword("Thanh toán GrabBike đi làm 35k"),
    "grabbike di lam"
  );

  const rules = [
    { id: "r1", keyword: "coffee", categoryId: "c-cafe", bucketId: "b-wants", hitCount: 2 },
    { id: "r2", keyword: "highlands coffee", categoryId: "c-special", bucketId: "b-wants", hitCount: 1 },
  ];
  const matched = matchLearnedRule("Mua Highlands Coffee chiều 60k", rules);
  assert.equal(matched?.id, "r2");
  assert.equal(matched?.categoryId, "c-special");
});

test("insights engine computes heatmap streaks, MoM deltas, and normalized event tags", () => {
  assert.equal(normalizeTagsString("#ĐàLạt, #ănnhóm dalat"), "dalat,annhom");

  const currTxs = [
    {
      id: "t1",
      amount: 500_000,
      type: "EXPENSE",
      description: "Khách sạn Đà Lạt",
      date: new Date(2026, 11, 1),
      tags: "dalat",
      category: { name: "Du lịch", color: "#0D9488" },
    },
    {
      id: "t2",
      amount: 100_000,
      type: "EXPENSE",
      description: "Ăn tối",
      date: new Date(2026, 11, 5),
      tags: "dalat,annhom",
      category: { name: "Ăn uống", color: "#F97316" },
    },
  ];
  const prevTxs = [
    {
      id: "p1",
      amount: 200_000,
      type: "EXPENSE",
      description: "Ăn tối tháng trước",
      date: new Date(2026, 10, 5),
      category: { name: "Ăn uống", color: "#F97316" },
    },
  ];

  const cal = buildSpendingCalendar("2026-12", currTxs, new Date(2026, 11, 6));
  assert.equal(cal.days.length, 31);
  assert.equal(cal.noSpendDays, 4); // days 2,3,4,6
  assert.equal(cal.bestNoSpendStreak, 3); // days 2,3,4
  assert.equal(cal.peakDay?.day, 1);

  const mom = buildMonthOverMonthInsights("2026-11", currTxs, prevTxs);
  assert.equal(mom.currentExpense, 600_000);
  assert.equal(mom.prevExpense, 200_000);
  assert.equal(mom.expenseDeltaPct, 200);
  assert.equal(mom.topDecreases[0]?.name, "Ăn uống");

  const tags = buildTagSummary(currTxs);
  assert.equal(tags[0]?.tag, "dalat");
  assert.equal(tags[0]?.expense, 600_000);
});

test("Vietnam UTC+7 timezone helpers handle UTC-to-VN midnight boundary accurately", () => {
  // 2026-11-30T17:30:00Z is 2026-12-01 00:30:00 in Vietnam (+07:00)
  const boundaryInstant = new Date("2026-11-30T17:30:00.000Z");
  const vnParts = getVietnamDateParts(boundaryInstant);
  assert.equal(vnParts.year, 2026);
  assert.equal(vnParts.month, 12);
  assert.equal(vnParts.day, 1);
  assert.equal(getMonthKey(boundaryInstant), "2026-12");

  const bounds = getMonthBounds("2026-12");
  assert.equal(bounds.start.toISOString(), "2026-11-30T17:00:00.000Z");
  assert.equal(bounds.end.toISOString(), "2026-12-31T16:59:59.999Z");
});

test("AES-256-GCM secret encryption, plaintext fallback, and rate limiter work securely", () => {
  const secret = "AIzaSyExampleKey1234567890";
  const encrypted = encryptSecret(secret);
  assert.ok(encrypted && encrypted.startsWith("enc:v1:"));
  assert.notEqual(encrypted, secret);
  assert.equal(decryptSecret(encrypted), secret);
  // Transparent backward compatibility for unencrypted legacy rows
  assert.equal(decryptSecret("legacy-plain-token"), "legacy-plain-token");
  // Tampered ciphertext returns null
  assert.equal(decryptSecret(`${encrypted}00`), null);

  const key = `test-rate-${Date.now()}`;
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, false);
  resetRateLimit(key);
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
});

test("resolveWalletByIdOrMethod matches exact walletId first then paymentMethod fallback", () => {
  const wallets = [
    { id: "w-vcb", paymentMethod: "BANK_TRANSFER" },
    { id: "w-tcb", paymentMethod: "BANK_TRANSFER" },
    { id: "w-cash", paymentMethod: "CASH" },
  ];
  assert.equal(resolveWalletByIdOrMethod(wallets, "w-tcb", "BANK_TRANSFER")?.id, "w-tcb");
  assert.equal(resolveWalletByIdOrMethod(wallets, null, "CASH")?.id, "w-cash");
  assert.equal(resolveWalletByIdOrMethod(wallets, "missing", "BANK_TRANSFER")?.id, "w-vcb");
});
