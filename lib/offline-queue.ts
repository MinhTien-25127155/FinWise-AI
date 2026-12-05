// c:/Users/PC/AppForSelf/FinWise-AI/lib/offline-queue.ts
// TypeScript / Browser Helper / PWA / FinWise AI — Offline Transaction Queue

export interface QueuedTransactionItem {
  id: string;
  createdAt: string;
  payload: Record<string, unknown>;
}

const STORAGE_KEY = "finwise_offline_tx_queue_v1";
const EVENT_NAME = "finwise:offline-queue-changed";

function notifyChange(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EVENT_NAME));
  }
}

export function getOfflineQueue(): QueuedTransactionItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedTransactionItem[]) : [];
  } catch {
    return [];
  }
}

function saveQueue(items: QueuedTransactionItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    notifyChange();
  } catch {
    // ignore storage quota errors
  }
}

export function enqueueOfflineTransaction(
  payload: Record<string, unknown>
): QueuedTransactionItem {
  const item: QueuedTransactionItem = {
    id: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    payload,
  };
  const current = getOfflineQueue();
  saveQueue([...current, item]);
  return item;
}

export async function flushOfflineQueue(): Promise<{
  synced: number;
  remaining: number;
}> {
  const queue = getOfflineQueue();
  if (queue.length === 0) return { synced: 0, remaining: 0 };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { synced: 0, remaining: queue.length };
  }

  let synced = 0;
  const remaining: QueuedTransactionItem[] = [];

  for (const item of queue) {
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.payload),
      });
      if (res.ok) {
        synced += 1;
      } else if (res.status >= 400 && res.status < 500 && res.status !== 401) {
        // Drop permanently invalid payload so it doesn't block queue forever
      } else {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }

  saveQueue(remaining);
  return { synced, remaining: remaining.length };
}

export function subscribeOfflineQueue(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENT_NAME, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT_NAME, callback);
    window.removeEventListener("storage", callback);
  };
}
