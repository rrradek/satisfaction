import { emptyQueue, type SessionRow, type SyncQueue } from '../domain/sessionLog';

export const SYNC_KEY = 'satisfaction.sync.v1';

function safeLocalStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

function isRow(v: unknown): v is SessionRow {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.client_id === 'string' &&
    typeof r.started_at === 'string' &&
    typeof r.ended_at === 'string' &&
    Array.isArray(r.tags)
  );
}

/** Reads the queue; anything unreadable yields an empty queue. */
export function loadSyncQueue(storage: Storage | undefined = safeLocalStorage()): SyncQueue {
  try {
    const text = storage?.getItem(SYNC_KEY);
    if (text == null) return emptyQueue();
    const raw: unknown = JSON.parse(text);
    if (typeof raw !== 'object' || raw === null) return emptyQueue();
    const { records, lastSyncAt } = raw as { records?: unknown; lastSyncAt?: unknown };
    return {
      records: Array.isArray(records) ? records.filter(isRow) : [],
      lastSyncAt: typeof lastSyncAt === 'number' && Number.isFinite(lastSyncAt) ? lastSyncAt : null,
    };
  } catch {
    return emptyQueue();
  }
}

export function saveSyncQueue(queue: SyncQueue, storage: Storage | undefined = safeLocalStorage()): boolean {
  try {
    if (!storage) return false;
    storage.setItem(SYNC_KEY, JSON.stringify(queue));
    return true;
  } catch {
    return false;
  }
}
