import { reduceQueue, type QueueAction, type SessionRow, type SyncQueue } from '../domain/sessionLog';
import { postSessionRow, type SupabaseConfig } from './supabase';

export const RETRY_MS = 60_000;

export interface SessionSync {
  /** Queues a row and tries to send the queue. No-op when the log is off. */
  enqueue(row: SessionRow): void;
  /** Sends the queue, oldest first; stops at the first failure. */
  flush(): Promise<void>;
  /** Flushes now and every 60 s until `stop`. */
  start(): void;
  stop(): void;
  subscribe(listener: () => void): () => void;
  /** `null` when the log is off (spec §24.1). */
  getSnapshot(): SyncQueue | null;
}

export interface SessionSyncDeps {
  /** `null`: log off, nothing is queued and no request is made. */
  config: SupabaseConfig | null;
  load: () => SyncQueue;
  save: (queue: SyncQueue) => void;
  clock: () => number;
  send?: (config: SupabaseConfig, row: SessionRow) => Promise<boolean>;
}

export function createSessionSync(deps: SessionSyncDeps): SessionSync {
  const { config } = deps;
  const send = deps.send ?? ((c: SupabaseConfig, row: SessionRow) => postSessionRow(c, row));
  let queue: SyncQueue | null = config === null ? null : deps.load();
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | undefined;
  let flushing: Promise<void> | null = null;
  let again = false;

  const apply = (action: QueueAction): void => {
    if (queue === null) return;
    queue = reduceQueue(queue, action, deps.clock());
    deps.save(queue);
    listeners.forEach((l) => l());
  };

  const drain = async (): Promise<void> => {
    if (config === null) return;
    for (;;) {
      const next = queue?.records[0];
      if (next === undefined) return;
      if (!(await send(config, next))) return;
      apply({ type: 'sent', clientId: next.client_id });
    }
  };

  const flush = (): Promise<void> => {
    if (config === null) return Promise.resolve();
    if (flushing !== null) {
      again = true;
      return flushing;
    }
    flushing = (async () => {
      do {
        again = false;
        await drain();
      } while (again);
    })().finally(() => {
      flushing = null;
    });
    return flushing;
  };

  return {
    enqueue(row) {
      if (config === null) return;
      apply({ type: 'enqueue', row });
      void flush();
    },
    flush,
    start() {
      if (config === null || timer !== undefined) return;
      void flush();
      timer = setInterval(() => void flush(), RETRY_MS);
    },
    stop() {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => queue,
  };
}
