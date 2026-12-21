import { AUTO_SAVE_TEXT, SAVE_ERROR_TEXT, createEffectRunner, type EffectRunner } from './effects';
import { reduce, type Action, type AppState } from './domain/state';
import { logIntentFor, rowForIntent, type LogIntent } from './domain/sessionLog';
import { timerMachine, type IdGenerator, type TimerAction } from './domain/timerMachine';
import { loadState, saveState } from './storage/appState';
import { openEntriesDb, type EntriesDb } from './storage/entriesDb';
import { loadSyncQueue, saveSyncQueue } from './storage/syncQueue';
import { createSessionSync, type SessionSync } from './sync/sessionSync';
import { readSupabaseConfig } from './sync/supabase';

/** Message for the error line, shown for `NOTICE_VISIBLE_MS` after `at`. */
export interface Notice {
  text: string;
  at: number;
}

export interface Snapshot {
  state: AppState;
  /** Last tick time, ms epoch. */
  now: number;
  notice: Notice | null;
}

export type StoreAction = Action | TimerAction;

export interface Store {
  subscribe(listener: () => void): () => void;
  getSnapshot(): Snapshot;
  /** Called after every history write finished (successfully or not). */
  subscribeHistory(listener: () => void): () => void;
  /** Tells history subscribers that entries were written outside the timer (calendar editor). */
  notifyHistory(): void;
  dispatch(action: StoreAction): void;
  start(): void;
  stop(): void;
}

export interface StoreDeps {
  runEffects: EffectRunner;
  newId: IdGenerator;
  /** Opens the history database; used to snapshot a project before it is deleted (§14.3). */
  getDb?: () => Promise<EntriesDb>;
  /** Log of finished sessions to Radek Lab (§24); leave out to switch it off. */
  sessionLog?: { sync: SessionSync; appVersion: string };
}

export const TICK_MS = 250;
export const NOTICE_VISIBLE_MS = 3500;

const RUN_ACTIONS: ReadonlySet<string> = new Set([
  'start',
  'pause',
  'resume',
  'plusFive',
  'endEarly',
  'abort',
  'tick',
  'plusFiveFocus',
  'startBreak',
  'skipBreak',
  'plusFiveBreak',
  'endBreak',
]);

function isRunAction(action: StoreAction): action is TimerAction {
  return RUN_ACTIONS.has(action.type);
}

export function createStore(
  initial: AppState,
  clock: () => number,
  persist: (state: AppState) => void,
  deps?: StoreDeps,
): Store {
  let snapshot: Snapshot = { state: initial, now: clock(), notice: null };
  const listeners = new Set<() => void>();
  const historyListeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | undefined;
  let pendingWrites = 0;

  const emit = (): void => listeners.forEach((l) => l());

  const notify = (text: string, at: number): void => {
    snapshot = { ...snapshot, notice: { text, at } };
    emit();
  };

  /** Writes history first and the state after it; a failed write still lets the phase change. */
  const executeEffects = async (
    effects: Parameters<EffectRunner>[0],
    runEffects: EffectRunner,
    at: number,
  ): Promise<void> => {
    pendingWrites += 1;
    try {
      const result = await runEffects(effects);
      const { state } = snapshot;
      if (
        result.entryId !== undefined &&
        state.phase === 'done' &&
        state.doneEntryId !== null &&
        state.doneEntryId !== result.entryId
      ) {
        snapshot = { ...snapshot, state: { ...state, doneEntryId: result.entryId } };
        emit();
      }
    } catch {
      notify(SAVE_ERROR_TEXT, at);
    } finally {
      pendingWrites -= 1;
      if (pendingWrites === 0) persist(snapshot.state);
      historyListeners.forEach((l) => l());
    }
  };

  /** Queues the log row for an entry that just became final (§24.4). */
  const logEntry = (intent: LogIntent, runStart: number | null): void => {
    const log = deps?.sessionLog;
    if (!log) return;
    if (intent.entry !== null) {
      const row = rowForIntent(intent, intent.entry, log.appVersion);
      if (row !== null) log.sync.enqueue(row);
      return;
    }
    if (runStart === null || !deps?.getDb) return;
    void deps
      .getDb()
      // A `done` entry whose start was edited in the calendar is not found, so no row is
      // logged for it (calendar edits are out of scope, spec §24.5).
      .then((db) => db.findTimerEntryByStart(runStart))
      .then((found) => {
        const entry = found?.id === intent.entryId ? found : undefined;
        const row = rowForIntent(intent, entry, log.appVersion);
        if (row !== null) log.sync.enqueue(row);
      })
      .catch(() => undefined);
  };

  const dispatch = (action: StoreAction): void => {
    const now = clock();
    const previous = snapshot.state;
    if (action.type === 'deleteProject' && deps?.getDb) {
      const doomed = previous.projects.find((p) => p.id === action.id);
      if (doomed !== undefined && reduce(previous, action, now) !== previous) {
        // Entries get the last name and color first; the project disappears only after that.
        pendingWrites += 1;
        void deps
          .getDb()
          .then((db) => db.snapshotProject(doomed.id, doomed.name, doomed.color))
          .catch(() => notify(SAVE_ERROR_TEXT, now))
          .finally(() => {
            pendingWrites -= 1;
            snapshot = { ...snapshot, state: reduce(snapshot.state, action, now) };
            if (pendingWrites === 0) persist(snapshot.state);
            emit();
            historyListeners.forEach((l) => l());
          });
        return;
      }
    }
    if (!isRunAction(action)) {
      const state = reduce(previous, action, now);
      snapshot = { ...snapshot, state, now };
      if (pendingWrites === 0) persist(state);
      emit();
      return;
    }
    const newId = deps?.newId ?? (() => crypto.randomUUID());
    const { state, effects } = timerMachine(previous, action, now, newId);
    const hasEffects = effects.addEntry !== undefined || effects.deleteEntryId !== undefined;
    if (state === previous && !hasEffects) {
      snapshot = { ...snapshot, now };
      if (action.type !== 'tick') emit();
      return;
    }
    snapshot = { ...snapshot, state, now };
    const intent = deps?.sessionLog ? logIntentFor(previous, state, action, effects) : null;
    if (intent !== null) logEntry(intent, previous.runStart);
    const autoSaved = previous.phase === 'run' && state.phase === 'idle' && action.type !== 'abort';
    if (autoSaved) snapshot = { ...snapshot, notice: { text: AUTO_SAVE_TEXT, at: now } };
    else if (action.type === 'start') snapshot = { ...snapshot, notice: null };
    if (hasEffects && deps) {
      void executeEffects(effects, deps.runEffects, now);
    } else if (pendingWrites === 0) {
      persist(state);
    }
    emit();
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    subscribeHistory(listener) {
      historyListeners.add(listener);
      return () => {
        historyListeners.delete(listener);
      };
    },
    notifyHistory() {
      historyListeners.forEach((l) => l());
    },
    dispatch,
    start() {
      if (timer !== undefined) return;
      deps?.sessionLog?.sync.start();
      // Catch up right away: a session may have ended while the app was closed (§3).
      dispatch({ type: 'tick' });
      timer = setInterval(() => {
        dispatch({ type: 'tick' });
        emit();
      }, TICK_MS);
    },
    stop() {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
      deps?.sessionLog?.sync.stop();
    },
  };
}

/** App-wide store backed by localStorage and IndexedDB. `Date.now()` is fine here, outside the domain. */
let dbPromise: ReturnType<typeof openEntriesDb> | undefined;
export function getDb(): ReturnType<typeof openEntriesDb> {
  dbPromise ??= openEntriesDb().catch((error: unknown) => {
    dbPromise = undefined;
    throw error;
  });
  return dbPromise;
}

/** Log of finished sessions; off when the Supabase build variables are missing (§24.1). */
export const sessionSync: SessionSync = createSessionSync({
  config: readSupabaseConfig({
    VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  }),
  load: () => loadSyncQueue(),
  save: (queue) => {
    saveSyncQueue(queue);
  },
  clock: () => Date.now(),
});

export const store: Store = createStore(
  loadState(),
  () => Date.now(),
  (s) => {
    saveState(s);
  },
  {
    runEffects: createEffectRunner(getDb),
    newId: () => crypto.randomUUID(),
    getDb,
    sessionLog: { sync: sessionSync, appVersion: __APP_VERSION__ },
  },
);
