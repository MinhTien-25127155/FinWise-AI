import { prisma } from "./prisma";
import { calculateAllocation, resolveBucketForCategory } from "./allocation-engine";
import { getMonthKey } from "./format";
import { recalculateMonthFinance } from "./finance-sync";

export async function seedDatabase(options: { reset?: boolean } = {}) {
  if (options.reset) {
    await prisma.alert.deleteMany();
    await prisma.transactionAllocation.deleteMany();
    await prisma.transaction.deleteMany();
    await prisma.category.deleteMany();
    await prisma.bucket.deleteMany();
    await prisma.allocationMethod.deleteMany();
    await prisma.userProfile.deleteMany();
  }

  const existingMethods = await prisma.allocationMethod.count();
  if (existingMethods > 0 && !options.reset) {
    return { skipped: true };
  }

  // 1. Create 5 Allocation Methods with Buckets
  const method503020 = await prisma.allocationMethod.create({
    data: {
      code: "50_30_20",
      name: "Quy tắc 50/30/20",
      description:
        "50% Nhu cầu thiết yếu, 30% Mong muốn & Hưởng thụ, 20% Tiết kiệm & Đầu tư. Phù hợp người có thu nhập ổn định.",
      isSystem: true,
      buckets: {
        create: [
          {
            name: "Nhu cầu thiết yếu",
            code: "NEEDS",
            percentage: 50,
            bucketType: "ESSENTIAL",
            color: "#3B82F6",
            icon: "Home",
            sortOrder: 1,
          },
          {
            name: "Mong muốn & Hưởng thụ",
            code: "WANTS",
            percentage: 30,
            bucketType: "DISCRETIONARY",
            color: "#F59E0B",
            icon: "Sparkles",
            sortOrder: 2,
          },
          {
            name: "Tiết kiệm & Đầu tư",
            code: "SAVINGS",
            percentage: 20,
            bucketType: "SAVINGS",
            color: "#10B981",
            icon: "PiggyBank",
            sortOrder: 3,
          },
        ],
      },
    },
    include: { buckets: true },
  });

  await prisma.allocationMethod.create({
    data: {
      code: "6_JARS",
      name: "Quy tắc 6 Chiếc Lọ (6 Jars)",
      description:
        "55% Thiết yếu, 10% Tiết kiệm dài hạn, 10% Giáo dục, 10% Hưởng thụ, 10% Tự do tài chính, 5% Cho đi.",
      isSystem: true,
      buckets: {
        create: [
          {
            name: "Chi tiêu thiết yếu (NEC)",
            code: "NEC",
            percentage: 55,
            bucketType: "ESSENTIAL",
            color: "#3B82F6",
            icon: "Home",
            sortOrder: 1,
          },
          {
            name: "Tiết kiệm dài hạn (LTSS)",
            code: "LTSS",
            percentage: 10,
            bucketType: "SAVINGS",
            color: "#10B981",
            icon: "PiggyBank",
            sortOrder: 2,
          },
          {
            name: "Giáo dục & Phát triển (EDU)",
            code: "EDU",
            percentage: 10,
            bucketType: "DISCRETIONARY",
            color: "#8B5CF6",
            icon: "GraduationCap",
            sortOrder: 3,
          },
          {
            name: "Hưởng thụ (PLAY)",
            code: "PLAY",
            percentage: 10,
            bucketType: "DISCRETIONARY",
            color: "#F59E0B",
            icon: "Sparkles",
            sortOrder: 4,
          },
          {
            name: "Tự do tài chính (FFA)",
            code: "FFA",
            percentage: 10,
            bucketType: "INVESTMENT",
            color: "#06B6D4",
            icon: "TrendingUp",
            sortOrder: 5,
          },
          {
            name: "Cho đi / Từ thiện (GIVE)",
            code: "GIVE",
            percentage: 5,
            bucketType: "GIVE",
            color: "#EC4899",
            icon: "Heart",
            sortOrder: 6,
          },
        ],
      },
    },
  });

  await prisma.allocationMethod.create({
    data: {
      code: "PAY_YOURSELF_FIRST",
      name: "Trả cho mình trước (Pay Yourself First)",
      description:
        "Trích cứng 25% vào Tiết kiệm & Đầu tư ngay khi có thu nhập, 75% còn lại cho mọi chi tiêu sinh hoạt.",
      isSystem: true,
      buckets: {
        create: [
          {
            name: "Tiết kiệm & Đầu tư bắt buộc",
            code: "PYF_SAVE",
            percentage: 25,
            bucketType: "SAVINGS",
            color: "#10B981",
            icon: "ShieldCheck",
            sortOrder: 1,
          },
          {
            name: "Quỹ Chi tiêu sinh hoạt",
            code: "PYF_SPEND",
            percentage: 75,
            bucketType: "ESSENTIAL",
            color: "#3B82F6",
            icon: "Wallet",
            sortOrder: 2,
          },
        ],
      },
    },
  });

  await prisma.allocationMethod.create({
    data: {
      code: "80_20",
      name: "Quy tắc 80/20",
      description:
        "Tối giản với 2 hũ: 20% Tiết kiệm cố định và 80% Chi tiêu linh hoạt. Ít thao tác quản lý.",
      isSystem: true,
      buckets: {
        create: [
          {
            name: "Tiết kiệm cố định",
            code: "SAVE_20",
            percentage: 20,
            bucketType: "SAVINGS",
            color: "#10B981",
            icon: "PiggyBank",
            sortOrder: 1,
          },
          {
            name: "Chi tiêu linh hoạt",
            code: "SPEND_80",
            percentage: 80,
            bucketType: "ESSENTIAL",
            color: "#6366F1",
            icon: "ShoppingBag",
            sortOrder: 2,
          },
        ],
      },
    },
  });

  await prisma.allocationMethod.create({
    data: {
      code: "CUSTOM",
      name: "Tùy chỉnh (Custom Allocation)",
      description:
        "Tự thiết kế số hũ, tên gọi, màu sắc và tỷ lệ % theo hoàn cảnh riêng (bắt buộc tổng = 100%).",
      isSystem: false,
      buckets: {
        create: [
          {
            name: "Thiết yếu thực tế",
            code: "C_NEEDS",
            percentage: 45,
            bucketType: "ESSENTIAL",
            color: "#3B82F6",
            icon: "Home",
            sortOrder: 1,
          },
          {
            name: "Quỹ Mục tiêu / Mua nhà",
            code: "C_GOAL",
            percentage: 15,
            bucketType: "SAVINGS",
            color: "#06B6D4",
            icon: "Target",
            sortOrder: 2,
          },
          {
            name: "Hưởng thụ & Giải trí",
            code: "C_WANTS",
            percentage: 20,
            bucketType: "DISCRETIONARY",
            color: "#F59E0B",
            icon: "Sparkles",
            sortOrder: 3,
          },
          {
            name: "Tiết kiệm dự phòng",
            code: "C_SAVE",
            percentage: 20,
            bucketType: "SAVINGS",
            color: "#10B981",
            icon: "PiggyBank",
            sortOrder: 4,
          },
        ],
      },
    },
  });

  // 2. Create UserProfile
  await prisma.userProfile.create({
    data: {
      id: "default-user",
      name: "Minh Anh",
      currency: "VND",
      monthlyIncomeGoal: 25000000,
      minSavingsRatePercent: 20,
      activeMethodId: method503020.id,
    },
  });

  // 3. Create Categories
  const needsBucket = method503020.buckets.find((b) => b.code === "NEEDS")!;
  const wantsBucket = method503020.buckets.find((b) => b.code === "WANTS")!;
  const savingsBucket = method503020.buckets.find((b) => b.code === "SAVINGS")!;

  const categoryDefs = [
    {
      name: "Lương chính",
      type: "INCOME",
      icon: "Briefcase",
      color: "#10B981",
      targetBucketType: "SAVINGS",
      preferredBucketCode: null,
      defaultBucketId: null,
    },
    {
      name: "Freelance & Thưởng",
      type: "INCOME",
      icon: "Laptop",
      color: "#06B6D4",
      targetBucketType: "SAVINGS",
      preferredBucketCode: null,
      defaultBucketId: null,
    },
    {
      name: "Thu nhập khác",
      type: "INCOME",
      icon: "Coins",
      color: "#34D399",
      targetBucketType: "SAVINGS",
      preferredBucketCode: null,
      defaultBucketId: null,
    },
    {
      name: "Nhà ở & Hóa đơn",
      type: "EXPENSE",
      icon: "Home",
      color: "#3B82F6",
      targetBucketType: "ESSENTIAL",
      preferredBucketCode: "NEC",
      defaultBucketId: needsBucket.id,
    },
    {
      name: "Ăn uống",
      type: "EXPENSE",
      icon: "Utensils",
      color: "#6366F1",
      targetBucketType: "ESSENTIAL",
      preferredBucketCode: "NEC",
      defaultBucketId: needsBucket.id,
    },
    {
      name: "Di chuyển",
      type: "EXPENSE",
      icon: "Car",
      color: "#0EA5E9",
      targetBucketType: "ESSENTIAL",
      preferredBucketCode: "NEC",
      defaultBucketId: needsBucket.id,
    },
    {
      name: "Sức khỏe",
      type: "EXPENSE",
      icon: "HeartPulse",
      color: "#14B8A6",
      targetBucketType: "ESSENTIAL",
      preferredBucketCode: "NEC",
      defaultBucketId: needsBucket.id,
    },
    {
      name: "Cafe & Giải khát",
      type: "EXPENSE",
      icon: "Coffee",
      color: "#F59E0B",
      targetBucketType: "DISCRETIONARY",
      preferredBucketCode: "PLAY",
      defaultBucketId: wantsBucket.id,
    },
    {
      name: "Mua sắm & Hưởng thụ",
      type: "EXPENSE",
      icon: "ShoppingBag",
      color: "#F97316",
      targetBucketType: "DISCRETIONARY",
      preferredBucketCode: "PLAY",
      defaultBucketId: wantsBucket.id,
    },
    {
      name: "Giải trí",
      type: "EXPENSE",
      icon: "Gamepad2",
      color: "#EF4444",
      targetBucketType: "DISCRETIONARY",
      preferredBucketCode: "PLAY",
      defaultBucketId: wantsBucket.id,
    },
    {
      name: "Giáo dục & Phát triển",
      type: "EXPENSE",
      icon: "GraduationCap",
      color: "#8B5CF6",
      targetBucketType: "DISCRETIONARY",
      preferredBucketCode: "EDU",
      defaultBucketId: wantsBucket.id,
    },
    {
      name: "Cho đi & Quà tặng",
      type: "EXPENSE",
      icon: "Gift",
      color: "#EC4899",
      targetBucketType: "GIVE",
      preferredBucketCode: "GIVE",
      defaultBucketId: wantsBucket.id,
    },
    {
      name: "Tiết kiệm & Đầu tư",
      type: "EXPENSE",
      icon: "PiggyBank",
      color: "#10B981",
      targetBucketType: "SAVINGS",
      preferredBucketCode: "FFA",
      defaultBucketId: savingsBucket.id,
    },
    {
      name: "Chi tiêu khác",
      type: "EXPENSE",
      icon: "CircleEllipsis",
      color: "#64748B",
      targetBucketType: "DISCRETIONARY",
      preferredBucketCode: "PLAY",
      defaultBucketId: wantsBucket.id,
    },
  ];

  const createdCategories = [];
  for (const def of categoryDefs) {
    createdCategories.push(await prisma.category.create({ data: def }));
  }

  const catByName = new Map(createdCategories.map((c) => [c.name, c]));
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed
  const todayDay = now.getDate();

  const dayInCurrentMonth = (preferredDay: number) => {
    const d = Math.min(preferredDay, todayDay);
    return new Date(year, month, Math.max(1, d), 9 + (preferredDay % 10), 15, 0);
  };

  const dayInPrevMonth = (day: number) => {
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    return new Date(year, month - 1, Math.min(day, prevMonthLastDay), 12, 0, 0);
  };

  const dayInTwoMonthsAgo = (day: number) => {
    const lastDay = new Date(year, month - 1, 0).getDate();
    return new Date(year, month - 2, Math.min(day, lastDay), 12, 0, 0);
  };

  // Helper to create income with auto-allocation rows
  async function createIncomeTx(
    amount: number,
    description: string,
    categoryName: string,
    date: Date,
    paymentMethod = "BANK_TRANSFER"
  ) {
    const cat = catByName.get(categoryName);
    const allocs = calculateAllocation(amount, method503020.buckets);
    return prisma.transaction.create({
      data: {
        amount,
        type: "INCOME",
        description,
        paymentMethod,
        date,
        categoryId: cat?.id ?? null,
        isAllocated: true,
        allocations: {
          create: allocs.map((a) => ({
            bucketId: a.bucketId,
            percentage: a.percentage,
            amount: a.amount,
          })),
        },
      },
    });
  }

  async function createExpenseTx(
    amount: number,
    description: string,
    categoryName: string,
    date: Date,
    paymentMethod = "BANK_TRANSFER"
  ) {
    const cat = catByName.get(categoryName);
    const bucket = resolveBucketForCategory(cat, method503020.buckets);
    return prisma.transaction.create({
      data: {
        amount,
        type: "EXPENSE",
        description,
        paymentMethod,
        date,
        categoryId: cat?.id ?? null,
        bucketId: bucket?.id ?? null,
      },
    });
  }

  // 4. Historical months (for charts & MoM trend)
  await createIncomeTx(23500000, "Lương tháng trước", "Lương chính", dayInPrevMonth(5));
  await createExpenseTx(6400000, "Tiền thuê căn hộ", "Nhà ở & Hóa đơn", dayInPrevMonth(6));
  await createExpenseTx(1050000, "Điện nước & Internet", "Nhà ở & Hóa đơn", dayInPrevMonth(8));
  await createExpenseTx(3200000, "Ăn uống & đi chợ tháng trước", "Ăn uống", dayInPrevMonth(12));
  await createExpenseTx(950000, "Đổ xăng & Grab", "Di chuyển", dayInPrevMonth(15));
  await createExpenseTx(1400000, "Mua sắm đồ dùng cá nhân", "Mua sắm & Hưởng thụ", dayInPrevMonth(18), "E_WALLET");
  await createExpenseTx(550000, "Cafe & xem phim", "Cafe & Giải khát", dayInPrevMonth(22), "E_WALLET");

  await createIncomeTx(21000000, "Lương 2 tháng trước", "Lương chính", dayInTwoMonthsAgo(5));
  await createExpenseTx(6400000, "Tiền thuê căn hộ", "Nhà ở & Hóa đơn", dayInTwoMonthsAgo(6));
  await createExpenseTx(3100000, "Ăn uống & sinh hoạt", "Ăn uống", dayInTwoMonthsAgo(14));
  await createExpenseTx(2200000, "Mua sắm & giải trí", "Mua sắm & Hưởng thụ", dayInTwoMonthsAgo(20));

  // 5. Current month seed data (25,000,000 VND income, 21,750,000 VND expense)
  // Designed to trigger:
  // - CRITICAL Overspending + Burn Rate on "Mong muốn & Hưởng thụ" (9,950,000 / 7,500,000 = 132.7%)
  // - WARNING Threshold on "Nhu cầu thiết yếu" (11,800,000 / 12,500,000 = 94.4%)
  // - UNDER_SAVING (13.0% vs target 20%, Savings Gap = 1,750,000 VND)
  await createIncomeTx(22000000, "Lương chính tháng này", "Lương chính", dayInCurrentMonth(1));
  await createIncomeTx(3000000, "Freelance thiết kế giao diện", "Freelance & Thưởng", dayInCurrentMonth(2));

  const currentExpenses: Array<[number, string, string, number, string]> = [
    [6445000, "Tiền thuê căn hộ & phí quản lý", "Nhà ở & Hóa đơn", 1, "BANK_TRANSFER"],
    [1150000, "Hóa đơn điện nước & Internet FPT", "Nhà ở & Hóa đơn", 1, "E_WALLET"],
    [1650000, "Đi siêu thị WinMart thực phẩm", "Ăn uống", 1, "E_WALLET"],
    [950000, "Cơm trưa văn phòng", "Ăn uống", 2, "CASH"],
    [55000, "Ăn sáng bún bò Huế", "Ăn uống", 2, "CASH"],
    [450000, "Đổ xăng & vé gửi xe tháng", "Di chuyển", 1, "CASH"],
    [400000, "Grab đi gặp khách hàng", "Di chuyển", 2, "E_WALLET"],
    [700000, "Khám nha khoa định kỳ", "Sức khỏe", 2, "BANK_TRANSFER"],
    // WANTS bucket (total 9,950,000 / 7,500,000 = 132.7%)
    [3950000, "Tai nghe chống ồn Sony WH-1000XM5", "Mua sắm & Hưởng thụ", 1, "CREDIT_CARD"],
    [2100000, "Đặt vé & homestay cuối tuần Đà Lạt", "Giải trí", 1, "BANK_TRANSFER"],
    [1185000, "Mua sắm quần áo Uniqlo", "Mua sắm & Hưởng thụ", 2, "CREDIT_CARD"],
    [950000, "Ăn lẩu nướng tụ tập bạn bè", "Cafe & Giải khát", 2, "E_WALLET"],
    [650000, "Khóa học Next.js & AI Product", "Giáo dục & Phát triển", 1, "BANK_TRANSFER"],
    [480000, "Highlands Coffee & Phúc Long", "Cafe & Giải khát", 2, "E_WALLET"],
    [320000, "Vé xem phim CGV & bắp nước", "Giải trí", 2, "E_WALLET"],
    [250000, "Quà sinh nhật đồng nghiệp", "Cho đi & Quà tặng", 2, "CASH"],
    [65000, "Trà sữa Gong Cha chiều", "Cafe & Giải khát", 2, "E_WALLET"],
  ];

  for (const [amount, desc, catName, day, pm] of currentExpenses) {
    await createExpenseTx(amount, desc, catName, dayInCurrentMonth(day), pm);
  }

  // Sync bucket amounts and alerts for current month
  const syncResult = await recalculateMonthFinance(getMonthKey(now));
  return { skipped: false, monthKey: getMonthKey(now), alertsCount: syncResult.alerts.length };
}
