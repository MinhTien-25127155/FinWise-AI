export type BucketType =
  | "ESSENTIAL"
  | "DISCRETIONARY"
  | "SAVINGS"
  | "INVESTMENT"
  | "GIVE";

export interface AllocationBucketInput {
  id: string;
  name: string;
  code: string;
  percentage: number;
  bucketType: string;
  color?: string;
  icon?: string;
}

export interface AllocationBreakdownItem {
  bucketId: string;
  bucketName: string;
  bucketCode: string;
  bucketType: string;
  percentage: number;
  amount: number;
  color?: string;
}

export function validatePercentages(buckets: { percentage: number }[]): {
  valid: boolean;
  total: number;
  error?: string;
} {
  if (buckets.length === 0) {
    return { valid: false, total: 0, error: "Phải có ít nhất 1 hũ tài chính." };
  }
  for (const b of buckets) {
    if (!Number.isFinite(b.percentage) || b.percentage < 0 || b.percentage > 100) {
      return {
        valid: false,
        total: 0,
        error: "Tỷ lệ phần trăm của mỗi hũ phải nằm trong khoảng 0% - 100%.",
      };
    }
  }
  const total = Math.round(buckets.reduce((acc, b) => acc + b.percentage, 0) * 100) / 100;
  if (Math.abs(total - 100) > 0.01) {
    return {
      valid: false,
      total,
      error: `Tổng tỷ lệ các hũ hiện tại là ${total}%, bắt buộc phải bằng 100%.`,
    };
  }
  return { valid: true, total: 100 };
}

/**
 * Splits an income amount into exact integer VND amounts across buckets,
 * guaranteeing that the sum of allocated amounts equals Math.round(totalAmount)
 * with zero rounding drift using largest-remainder (Hamilton) method.
 */
export function calculateAllocation(
  totalAmount: number,
  buckets: AllocationBucketInput[]
): AllocationBreakdownItem[] {
  const targetTotal = Math.round(totalAmount);
  if (targetTotal <= 0 || buckets.length === 0) {
    return buckets.map((b) => ({
      bucketId: b.id,
      bucketName: b.name,
      bucketCode: b.code,
      bucketType: b.bucketType,
      percentage: b.percentage,
      amount: 0,
      color: b.color,
    }));
  }

  const pctSum = buckets.reduce((sum, b) => sum + b.percentage, 0);
  const divisor = pctSum > 0 ? pctSum : 100;

  const exactParts = buckets.map((b, index) => {
    const exact = (targetTotal * b.percentage) / divisor;
    const floored = Math.floor(exact);
    return {
      index,
      bucket: b,
      floored,
      remainder: exact - floored,
    };
  });

  const flooredSum = exactParts.reduce((s, p) => s + p.floored, 0);
  let remaining = targetTotal - flooredSum;

  const byRemainder = [...exactParts].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return b.bucket.percentage - a.bucket.percentage;
  });

  const extraByIndex = new Map<number, number>();
  for (let i = 0; i < byRemainder.length && remaining > 0; i++) {
    extraByIndex.set(byRemainder[i].index, 1);
    remaining -= 1;
  }

  return exactParts.map((part) => ({
    bucketId: part.bucket.id,
    bucketName: part.bucket.name,
    bucketCode: part.bucket.code,
    bucketType: part.bucket.bucketType,
    percentage: part.bucket.percentage,
    amount: part.floored + (extraByIndex.get(part.index) ?? 0),
    color: part.bucket.color,
  }));
}

export interface CategoryMappingHint {
  targetBucketType: string;
  preferredBucketCode?: string | null;
  defaultBucketId?: string | null;
}

/**
 * Resolves the appropriate Bucket in the currently active allocation method for a given category.
 */
export function resolveBucketForCategory<T extends AllocationBucketInput>(
  category: CategoryMappingHint | null | undefined,
  activeBuckets: T[]
): T | undefined {
  if (activeBuckets.length === 0) return undefined;
  if (!category) {
    return (
      activeBuckets.find((b) => b.bucketType === "DISCRETIONARY") ??
      activeBuckets.find((b) => b.bucketType === "ESSENTIAL") ??
      activeBuckets[0]
    );
  }

  if (category.defaultBucketId) {
    const direct = activeBuckets.find((b) => b.id === category.defaultBucketId);
    if (direct) return direct;
  }

  if (category.preferredBucketCode) {
    const byCode = activeBuckets.find((b) => b.code === category.preferredBucketCode);
    if (byCode) return byCode;
  }

  const byType = activeBuckets.find((b) => b.bucketType === category.targetBucketType);
  if (byType) return byType;

  // Fallback mapping when method has fewer bucket types (e.g. Pay Yourself First / 80-20)
  if (
    category.targetBucketType === "DISCRETIONARY" ||
    category.targetBucketType === "GIVE" ||
    category.targetBucketType === "ESSENTIAL"
  ) {
    const spendingBucket = activeBuckets.find(
      (b) => b.bucketType === "ESSENTIAL" || b.bucketType === "DISCRETIONARY"
    );
    if (spendingBucket) return spendingBucket;
  }

  if (category.targetBucketType === "INVESTMENT" || category.targetBucketType === "SAVINGS") {
    const savingBucket = activeBuckets.find(
      (b) => b.bucketType === "SAVINGS" || b.bucketType === "INVESTMENT"
    );
    if (savingBucket) return savingBucket;
  }

  return activeBuckets[0];
}

export function isSavingsBucketType(bucketType: string): boolean {
  return bucketType === "SAVINGS" || bucketType === "INVESTMENT";
}
