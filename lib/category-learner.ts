import { prisma } from "./prisma";

export interface LearnedRuleOption {
  id: string;
  keyword: string;
  categoryId: string | null;
  bucketId: string | null;
  hitCount: number;
}

const NOISE_PREFIXES =
  /^(?:sang|trua|chieu|toi|hom nay|hom qua|mua|an|uong|tra|thanh toan|hoa don|chi|thu|phi|tien|nap|chuyen khoan|ck|qr)\s+/i;

export function normalizeRuleText(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extracts a clean reusable merchant/item keyword from a transaction description.
 * Example: "Thanh toán Highlands Coffee 55k" -> "highlands coffee"
 */
export function extractMerchantKeyword(description: string): string | null {
  let clean = normalizeRuleText(description)
    .replace(/\b\d+(?:k|tr|m|d|vnd)?\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Strip up to 2 leading generic verbs
  for (let i = 0; i < 2; i++) {
    clean = clean.replace(NOISE_PREFIXES, "").trim();
  }

  if (clean.length < 3) return null;
  // Keep first 3 meaningful words so rule matches reliably
  const words = clean.split(" ").filter((w) => w.length >= 2);
  if (words.length === 0) return null;
  const keyword = words.slice(0, 3).join(" ").slice(0, 40).trim();
  return keyword.length >= 3 ? keyword : null;
}

/**
 * Matches a transaction description against user-learned rules (longest/most-used keyword wins).
 */
export function matchLearnedRule(
  description: string,
  rules: LearnedRuleOption[]
): LearnedRuleOption | null {
  if (rules.length === 0) return null;
  const norm = normalizeRuleText(description);
  if (!norm) return null;

  const sorted = [...rules].sort(
    (a, b) => b.keyword.length - a.keyword.length || b.hitCount - a.hitCount
  );

  for (const rule of sorted) {
    if (!rule.keyword) continue;
    if (norm === rule.keyword || norm.includes(rule.keyword)) {
      return rule;
    }
  }
  return null;
}

/**
 * Saves or reinforces a user's personal categorization rule whenever they save/edit a transaction.
 */
export async function learnRuleFromTransaction(
  userId: string,
  description: string,
  categoryId: string | null,
  bucketId: string | null
): Promise<void> {
  if (!categoryId && !bucketId) return;
  const keyword = extractMerchantKeyword(description);
  if (!keyword) return;

  try {
    await prisma.categoryRule.upsert({
      where: { userId_keyword: { userId, keyword } },
      create: {
        userId,
        keyword,
        categoryId,
        bucketId,
        hitCount: 1,
      },
      update: {
        categoryId,
        bucketId,
        hitCount: { increment: 1 },
      },
    });
  } catch {
    // Non-critical background learning should never fail a transaction save
  }
}
