import { prisma } from "./prisma";
import { calculateAllocation, resolveBucketForCategory } from "./allocation-engine";
import { getMonthKey } from "./format";
import { recalculateMonthFinance } from "./finance-sync";
import { hashPassword } from "./auth";

export const DEMO_EMAIL = "demo@finwise.vn";
export const DEMO_PASSWORD = "123456";

export async function ensureSystemMethodsAndCategories() {
  const existingMethods = await prisma.allocationMethod.count();
  if (existingMethods === 0) {
    await createDefaultMethodsAndCategories();
  }
  // Ensure demo account exists for 1-click Demo Login
  const demoUser = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (!demoUser) {
    await prisma.user.create({
      data: {
        id: "default-user",
        email: DEMO_EMAIL,
        passwordHash: hashPassword(DEMO_PASSWORD),
        name: "Minh Anh",
      },
    });
  }
}

async function createDefaultMethodsAndCategories() {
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
            color: "#2563EB",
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
          { name: "Chi tiêu thiết yếu (NEC)", code: "NEC", percentage: 55, bucketType: "ESSENTIAL", color: "#2563EB", icon: "Home", sortOrder: 1 },
          { name: "Tiết kiệm dài hạn (LTSS)", code: "LTSS", percentage: 10, bucketType: "SAVINGS", color: "#10B981", icon: "PiggyBank", sortOrder: 2 },
          { name: "Giáo dục & Phát triển (EDU)", code: "EDU", percentage: 10, bucketType: "DISCRETIONARY", color: "#8B5CF6", icon: "GraduationCap", sortOrder: 3 },
          { name: "Hưởng thụ (PLAY)", code: "PLAY", percentage: 10, bucketType: "DISCRETIONARY", color: "#F59E0B", icon: "Sparkles", sortOrder: 4 },
          { name: "Tự do tài chính (FFA)", code: "FFA", percentage: 10, bucketType: "INVESTMENT", color: "#06B6D4", icon: "TrendingUp", sortOrder: 5 },
          { name: "Cho đi / Từ thiện (GIVE)", code: "GIVE", percentage: 5, bucketType: "GIVE", color: "#EC4899", icon: "Heart", sortOrder: 6 },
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
          { name: "Tiết kiệm & Đầu tư bắt buộc", code: "PYF_SAVE", percentage: 25, bucketType: "SAVINGS", color: "#10B981", icon: "ShieldCheck", sortOrder: 1 },
          { name: "Quỹ Chi tiêu sinh hoạt", code: "PYF_SPEND", percentage: 75, bucketType: "ESSENTIAL", color: "#2563EB", icon: "Wallet", sortOrder: 2 },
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
          { name: "Tiết kiệm cố định", code: "SAVE_20", percentage: 20, bucketType: "SAVINGS", color: "#10B981", icon: "PiggyBank", sortOrder: 1 },
          { name: "Chi tiêu linh hoạt", code: "SPEND_80", percentage: 80, bucketType: "ESSENTIAL", color: "#6366F1", icon: "ShoppingBag", sortOrder: 2 },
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
          { name: "Thiết yếu thực tế", code: "C_NEEDS", percentage: 45, bucketType: "ESSENTIAL", color: "#2563EB", icon: "Home", sortOrder: 1 },
          { name: "Quỹ Mục tiêu / Mua nhà", code: "C_GOAL", percentage: 15, bucketType: "SAVINGS", color: "#06B6D4", icon: "Target", sortOrder: 2 },
          { name: "Hưởng thụ & Giải trí", code: "C_WANTS", percentage: 20, bucketType: "DISCRETIONARY", color: "#F59E0B", icon: "Sparkles", sortOrder: 3 },
          { name: "Tiết kiệm dự phòng", code: "C_SAVE", percentage: 20, bucketType: "SAVINGS", color: "#10B981", icon: "PiggyBank", sortOrder: 4 },
        ],
      },
    },
  });

  const needsBucket = method503020.buckets.find((b) => b.code === "NEEDS")!;
  const wantsBucket = method503020.buckets.find((b) => b.code === "WANTS")!;
  const savingsBucket = method503020.buckets.find((b) => b.code === "SAVINGS")!;

  const categoryDefs = [
    { name: "Lương chính", type: "INCOME", icon: "Briefcase", color: "#10B981", targetBucketType: "SAVINGS", preferredBucketCode: null, defaultBucketId: null },
    { name: "Freelance & Thưởng", type: "INCOME", icon: "Laptop", color: "#06B6D4", targetBucketType: "SAVINGS", preferredBucketCode: null, defaultBucketId: null },
    { name: "Thu nhập khác", type: "INCOME", icon: "Coins", color: "#34D399", targetBucketType: "SAVINGS", preferredBucketCode: null, defaultBucketId: null },
    { name: "Nhà ở & Hóa đơn", type: "EXPENSE", icon: "Home", color: "#2563EB", targetBucketType: "ESSENTIAL", preferredBucketCode: "NEC", defaultBucketId: needsBucket.id },
    { name: "Ăn uống", type: "EXPENSE", icon: "Utensils", color: "#6366F1", targetBucketType: "ESSENTIAL", preferredBucketCode: "NEC", defaultBucketId: needsBucket.id },
    { name: "Di chuyển", type: "EXPENSE", icon: "Car", color: "#0EA5E9", targetBucketType: "ESSENTIAL", preferredBucketCode: "NEC", defaultBucketId: needsBucket.id },
    { name: "Sức khỏe", type: "EXPENSE", icon: "HeartPulse", color: "#14B8A6", targetBucketType: "ESSENTIAL", preferredBucketCode: "NEC", defaultBucketId: needsBucket.id },
    { name: "Cafe & Giải khát", type: "EXPENSE", icon: "Coffee", color: "#F59E0B", targetBucketType: "DISCRETIONARY", preferredBucketCode: "PLAY", defaultBucketId: wantsBucket.id },
    { name: "Mua sắm & Hưởng thụ", type: "EXPENSE", icon: "ShoppingBag", color: "#F97316", targetBucketType: "DISCRETIONARY", preferredBucketCode: "PLAY", defaultBucketId: wantsBucket.id },
    { name: "Giải trí", type: "EXPENSE", icon: "Gamepad2", color: "#EF4444", targetBucketType: "DISCRETIONARY", preferredBucketCode: "PLAY", defaultBucketId: wantsBucket.id },
    { name: "Giáo dục & Phát triển", type: "EXPENSE", icon: "GraduationCap", color: "#8B5CF6", targetBucketType: "DISCRETIONARY", preferredBucketCode: "EDU", defaultBucketId: wantsBucket.id },
    { name: "Cho đi & Quà tặng", type: "EXPENSE", icon: "Gift", color: "#EC4899", targetBucketType: "GIVE", preferredBucketCode: "GIVE", defaultBucketId: wantsBucket.id },
    { name: "Tiết kiệm & Đầu tư", type: "EXPENSE", icon: "PiggyBank", color: "#10B981", targetBucketType: "SAVINGS", preferredBucketCode: "FFA", defaultBucketId: savingsBucket.id },
    { name: "Chi tiêu khác", type: "EXPENSE", icon: "CircleEllipsis", color: "#64748B", targetBucketType: "DISCRETIONARY", preferredBucketCode: "PLAY", defaultBucketId: wantsBucket.id },
  ];

  for (const def of categoryDefs) {
    await prisma.category.create({ data: def });
  }

  return method503020;
}

export async function seedDatabase(
  options: { reset?: boolean; userId?: string } = {}
) {
  const userId = options.userId || "default-user";

  if (options.reset && userId === "default-user") {
    await prisma.chatMessage.deleteMany({ where: { userId } });
    await prisma.recurringBill.deleteMany({ where: { userId } });
    await prisma.savingsGoal.deleteMany({ where: { userId } });
    await prisma.debtRecord.deleteMany({ where: { userId } });
    await prisma.alert.deleteMany({ where: { userId } });
    await prisma.transactionAllocation.deleteMany();
    await prisma.transaction.deleteMany({ where: { userId } });
    await prisma.category.deleteMany();
    await prisma.bucket.deleteMany();
    await prisma.allocationMethod.deleteMany();
    await prisma.userProfile.deleteMany({ where: { id: userId } });
  } else if (options.reset) {
    await prisma.chatMessage.deleteMany({ where: { userId } });
    await prisma.recurringBill.deleteMany({ where: { userId } });
    await prisma.savingsGoal.deleteMany({ where: { userId } });
    await prisma.debtRecord.deleteMany({ where: { userId } });
    await prisma.alert.deleteMany({ where: { userId } });
    await prisma.transaction.deleteMany({ where: { userId } });
  }

  await ensureSystemMethodsAndCategories();

  const existingTx = await prisma.transaction.count({ where: { userId } });
  if (existingTx > 0 && !options.reset) {
    return { skipped: true };
  }

  const method503020 = await prisma.allocationMethod.findUnique({
    where: { code: "50_30_20" },
    include: { buckets: { orderBy: { sortOrder: "asc" } } },
  });
  if (!method503020) throw new Error("Missing 50_30_20 method");

  await prisma.userProfile.upsert({
    where: { id: userId },
    create: {
      id: userId,
      name: "Minh Anh",
      currency: "VND",
      monthlyIncomeGoal: 25000000,
      minSavingsRatePercent: 20,
      activeMethodId: method503020.id,
    },
    update: {
      activeMethodId: method503020.id,
      monthlyIncomeGoal: 25000000,
      minSavingsRatePercent: 20,
    },
  });

  const categories = await prisma.category.findMany();
  const catByName = new Map(categories.map((c) => [c.name, c]));
  const needsBucket = method503020.buckets.find((b) => b.code === "NEEDS")!;
  const wantsBucket = method503020.buckets.find((b) => b.code === "WANTS")!;

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const todayDay = now.getDate();

  const dayInCurrentMonth = (preferredDay: number) => {
    const d = Math.min(preferredDay, todayDay);
    return new Date(year, month, Math.max(1, d), 9 + (preferredDay % 10), 15, 0);
  };
  const dayInPrevMonth = (day: number) => {
    const last = new Date(year, month, 0).getDate();
    return new Date(year, month - 1, Math.min(day, last), 12, 0, 0);
  };
  const dayInTwoMonthsAgo = (day: number) => {
    const last = new Date(year, month - 1, 0).getDate();
    return new Date(year, month - 2, Math.min(day, last), 12, 0, 0);
  };

  async function createIncomeTx(
    amount: number,
    description: string,
    categoryName: string,
    date: Date,
    paymentMethod = "BANK_TRANSFER"
  ) {
    const cat = catByName.get(categoryName);
    const allocs = calculateAllocation(amount, method503020!.buckets);
    return prisma.transaction.create({
      data: {
        userId,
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
    const bucket = resolveBucketForCategory(cat, method503020!.buckets);
    return prisma.transaction.create({
      data: {
        userId,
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

  // Historical months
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

  // Current month transactions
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

  // Seed Recurring Bills
  const currentMonthKey = getMonthKey(now);
  await prisma.recurringBill.createMany({
    data: [
      {
        userId,
        name: "Tiền thuê căn hộ & quản lý",
        amount: 6445000,
        type: "EXPENSE",
        dayOfMonth: 5,
        paymentMethod: "BANK_TRANSFER",
        categoryId: catByName.get("Nhà ở & Hóa đơn")?.id ?? null,
        bucketId: needsBucket.id,
        lastPaidMonth: currentMonthKey,
        note: "Chuyển khoản chủ nhà trước ngày 5",
      },
      {
        userId,
        name: "Internet FPT & Truyền hình",
        amount: 280000,
        type: "EXPENSE",
        dayOfMonth: 8,
        paymentMethod: "E_WALLET",
        categoryId: catByName.get("Nhà ở & Hóa đơn")?.id ?? null,
        bucketId: needsBucket.id,
        lastPaidMonth: null,
        note: "Tự động nhắc đóng cước hàng tháng",
      },
      {
        userId,
        name: "Gói Netflix + Spotify Family",
        amount: 220000,
        type: "EXPENSE",
        dayOfMonth: 12,
        paymentMethod: "CREDIT_CARD",
        categoryId: catByName.get("Giải trí")?.id ?? null,
        bucketId: wantsBucket.id,
        lastPaidMonth: null,
        note: "Trừ qua thẻ tín dụng",
      },
      {
        userId,
        name: "Lương chính hàng tháng",
        amount: 22000000,
        type: "INCOME",
        dayOfMonth: 1,
        paymentMethod: "BANK_TRANSFER",
        categoryId: catByName.get("Lương chính")?.id ?? null,
        bucketId: null,
        lastPaidMonth: currentMonthKey,
        note: "Tự động phân bổ 50/30/20 khi ghi nhận",
      },
    ],
  });

  // Seed Savings Goals & Emergency Fund
  await prisma.savingsGoal.createMany({
    data: [
      {
        userId,
        name: "Quỹ Khẩn cấp (6 tháng sinh hoạt)",
        targetAmount: 90000000,
        currentAmount: 36000000,
        monthlyContribution: 3500000,
        icon: "ShieldCheck",
        color: "#10B981",
        isEmergencyFund: true,
      },
      {
        userId,
        name: "Mua MacBook Pro M4 phục vụ công việc",
        targetAmount: 38000000,
        currentAmount: 14500000,
        monthlyContribution: 2500000,
        icon: "Laptop",
        color: "#2563EB",
        isEmergencyFund: false,
      },
      {
        userId,
        name: "Du lịch Nhật Bản mùa thu",
        targetAmount: 35000000,
        currentAmount: 9000000,
        monthlyContribution: 2000000,
        icon: "Sparkles",
        color: "#F59E0B",
        isEmergencyFund: false,
      },
    ],
  });

  // Seed Credit Cards, Installments & Debts
  await prisma.debtRecord.createMany({
    data: [
      {
        userId,
        kind: "CREDIT_CARD",
        title: "Thẻ tín dụng Techcombank Visa",
        counterparty: "Techcombank",
        totalAmount: 15000000,
        remainingAmount: 5135000,
        monthlyPayment: 5135000,
        statementDay: 20,
        dueDay: 5,
        status: "ACTIVE",
        note: "Dư nợ sao kê kỳ này (Tai nghe Sony + Uniqlo)",
      },
      {
        userId,
        kind: "INSTALLMENT",
        title: "Trả góp 0% iPhone 16 Pro (6/12 kỳ)",
        counterparty: "FPT Shop / Kredivo",
        totalAmount: 24000000,
        remainingAmount: 12000000,
        monthlyPayment: 2000000,
        dueDay: 15,
        status: "ACTIVE",
        note: "Còn 6 kỳ trả góp 0% lãi suất",
      },
      {
        userId,
        kind: "LENT",
        title: "Ứng tiền ăn lẩu & cafe nhóm",
        counterparty: "Nguyễn Minh Tuấn",
        totalAmount: 480000,
        remainingAmount: 480000,
        monthlyPayment: 0,
        status: "ACTIVE",
        note: "Chia bill nhóm tối thứ 6",
      },
    ],
  });

  const syncResult = await recalculateMonthFinance(currentMonthKey, userId);
  return { skipped: false, monthKey: currentMonthKey, alertsCount: syncResult.alerts.length };
}
