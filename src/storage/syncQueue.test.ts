import { describe, expect, it, vi } from 'vitest';
import { emptyQueue, entryToRow, type SessionRow, type SyncQueue } from '../domain/sessionLog';
import { createSessionSync } from '../sync/sessionSync';
import { loadSyncQueue, saveSyncQueue, SYNC_KEY } from './syncQueue';

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

const asStorage = (s: MemoryStorage): Storage => s as unknown as Storage;

function row(id: string): SessionRow {
  return entryToRow(
    {
      id,
      kind: 'focus',
      start: 1_700_000_000_000,
      end: 1_700_000_900_000,
      pausedMs: 0,
      projectId: null,
      projectName: 'P',
      projectColor: '',
      intent: 'x',
      source: 'timer',
      createdAt: 0,
      updatedAt: 0,
    },
    'continued',
    900,
    '2026-12-21',
  );
}

const CONFIG = { url: 'https://p.supabase.co', key: 'sb_publishable_x' };

function make(storage: MemoryStorage, send: (c: unknown, r: SessionRow) => Promise<boolean>) {
  return createSessionSync({
    config: CONFIG,
    load: () => loadSyncQueue(asStorage(storage)),
    save: (q: SyncQueue) => {
      saveSyncQueue(q, asStorage(storage));
    },
    clock: () => 1000,
    send,
  });
}

describe('sync queue storage', () => {
  it('survives a reload', async () => {
    const storage = new MemoryStorage();
    const first = make(storage, async () => false);
    first.enqueue(row('a'));
    first.enqueue(row('b'));
    await first.flush();
    const second = make(storage, async () => false);
    expect(second.getSnapshot()?.records.map((r) => r.client_id)).toEqual(['sf-a', 'sf-b']);
    expect(storage.getItem(SYNC_KEY)).not.toBeNull();
  });

  it('falls back to an empty queue on garbage', () => {
    const storage = new MemoryStorage();
    storage.setItem(SYNC_KEY, '{nope');
    expect(loadSyncQueue(asStorage(storage))).toEqual(emptyQueue());
    storage.setItem(SYNC_KEY, JSON.stringify({ records: [1, { client_id: 'x' }], lastSyncAt: 'z' }));
    expect(loadSyncQueue(asStorage(storage))).toEqual(emptyQueue());
  });
});

describe('session sync', () => {
  it('sends oldest first and drops sent records', async () => {
    const storage = new MemoryStorage();
    const sent: string[] = [];
    const sync = make(storage, async (_c, r) => {
      sent.push(r.client_id);
      return true;
    });
    sync.enqueue(row('a'));
    sync.enqueue(row('b'));
    await sync.flush();
    expect(sent).toEqual(['sf-a', 'sf-b']);
    expect(sync.getSnapshot()).toEqual({ records: [], lastSyncAt: 1000 });
  });

  it('keeps a record and stops when sending fails, then retries later', async () => {
    const storage = new MemoryStorage();
    let ok = false;
    const send = vi.fn(async () => ok);
    const sync = make(storage, send);
    sync.enqueue(row('a'));
    sync.enqueue(row('b'));
    await sync.flush();
    expect(sync.getSnapshot()?.records).toHaveLength(2);
    ok = true;
    await sync.flush();
    expect(sync.getSnapshot()?.records).toHaveLength(0);
  });

  it('does nothing when the log is off', async () => {
    const send = vi.fn(async () => true);
    const sync = createSessionSync({
      config: null,
      load: () => emptyQueue(),
      save: () => undefined,
      clock: () => 0,
      send,
    });
    sync.enqueue(row('a'));
    sync.start();
    await sync.flush();
    expect(sync.getSnapshot()).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('retries every 60 s while running', async () => {
    vi.useFakeTimers();
    try {
      const storage = new MemoryStorage();
      let ok = false;
      const sync = make(storage, async () => ok);
      sync.enqueue(row('a'));
      sync.start();
      await vi.advanceTimersByTimeAsync(0);
      ok = true;
      await vi.advanceTimersByTimeAsync(60_000);
      expect(sync.getSnapshot()?.records).toHaveLength(0);
      sync.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
