export interface BucketDTO {
  id: string;
  methodId: string;
  name: string;
  code: string;
  percentage: number;
  bucketType: string;
  color: string;
  icon: string;
  sortOrder: number;
  allocatedAmount: number;
  spentAmount: number;
}

export interface AllocationMethodDTO {
  id: string;
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  buckets: BucketDTO[];
}

export interface CategoryDTO {
  id: string;
  name: string;
  type: string; // "INCOME" | "EXPENSE"
  icon: string;
  color: string;
  targetBucketType: string;
  preferredBucketCode: string | null;
  defaultBucketId: string | null;
}

export interface TransactionAllocationDTO {
  id: string;
  bucketId: string;
  percentage: number;
  amount: number;
  bucket?: BucketDTO;
}

export interface TransactionDTO {
  id: string;
  amount: number;
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  description: string;
  note: string | null;
  paymentMethod: string;
  toPaymentMethod?: string | null;
  walletId?: string | null;
  toWalletId?: string | null;
  tags?: string | null;
  date: string;
  categoryId: string | null;
  category?: CategoryDTO | null;
  bucketId: string | null;
  bucket?: BucketDTO | null;
  toBucketId: string | null;
  toBucket?: BucketDTO | null;
  isAllocated: boolean;
  allocations?: TransactionAllocationDTO[];
}

export interface AlertDTO {
  id: string;
  type: string;
  severity: "INFO" | "WARNING" | "DANGER" | "CRITICAL";
  title: string;
  message: string;
  actionHint: string | null;
  bucketId: string | null;
  isRead: boolean;
  monthKey: string;
  createdAt: string;
}

export interface HealthScoreDTO {
  totalScore: number;
  grade: string;
  pillars: {
    savings: { score: number; max: 35; label: string };
    discipline: { score: number; max: 30; label: string };
    burnRate: { score: number; max: 20; label: string };
    stability: { score: number; max: 15; label: string };
  };
  optimizationSuggestion: string | null;
}

export interface WalletDTO {
  id: string;
  name: string;
  paymentMethod: string;
  initialBalance: number;
  currentBalance: number;
  monthIncome: number;
  monthExpense: number;
  color: string;
  icon: string;
}

export interface CategoryRuleDTO {
  id: string;
  keyword: string;
  categoryId: string | null;
  categoryName?: string | null;
  bucketId: string | null;
  bucketName?: string | null;
  hitCount: number;
}

export interface QuickTemplateDTO {
  id: string;
  name: string;
  amount: number;
  type: "EXPENSE" | "INCOME";
  categoryId: string | null;
  bucketId: string | null;
  paymentMethod: string;
  icon: string;
  color: string;
}

export type DashboardResponse = DashboardPayload;

export interface DashboardPayload {
  monthKey: string;
  profile: {
    id: string;
    name: string;
    currency: string;
    monthlyIncomeGoal: number;
    minSavingsRatePercent: number;
    activeMethodId: string | null;
    hasGeminiKey: boolean;
  };
  activeMethod: AllocationMethodDTO;
  methods: AllocationMethodDTO[];
  categories: CategoryDTO[];
  wallets?: WalletDTO[];
  dueBills?: Array<{
    id: string;
    name: string;
    amount: number;
    type: string;
    dayOfMonth: number;
  }>;
  dueCards?: Array<{
    id: string;
    title: string;
    counterparty: string | null;
    remainingAmount: number;
    statementDay: number | null;
    dueDay: number | null;
    kind: string;
  }>;
  kpis: {
    totalIncome: number;
    totalExpense: number;
    netSavings: number;
    actualSavingsRate: number;
    targetSavingsPercent: number;
    targetSavingsAmount: number;
    savingsGap: number;
    dailyCutNeeded: number;
    dailySafeToSpend: number;
    remainingDays: number;
    monthTimeRatio: number;
  };
  healthScore: HealthScoreDTO;
  alerts: AlertDTO[];
  recentTransactions: TransactionDTO[];
  monthlyTrend: Array<{
    month: string;
    label: string;
    income: number;
    expense: number;
    savings: number;
  }>;
  categoryBreakdown: Array<{
    name: string;
    color: string;
    total: number;
  }>;
}
