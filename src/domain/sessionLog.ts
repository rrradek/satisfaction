import { workedSeconds, type Entry } from './entry';
import type { AppState } from './state';
import type { Effects, TimerAction } from './timerMachine';

/** Registry values of the focus session logging standard (spec §24.1, §24.3). */
export const LOG_APP = 'satisfaction-web';
export const LOG_CLIENT_ID_PREFIX = 'sf-';
export const LOG_DEVICE = 'mac';
export const BREAK_TASK = 'Przerwa';
/** Title of a session without intent and project (spec §9). */
const FALLBACK_TASK = 'Skupienie';
/** Entries with less worked time than this never reach the log (spec §24.4). */
export const MIN_LOGGED_SECONDS = 30;

export type Outcome = 'continued' | 'stopped' | 'interrupted';

/** One `public.focus_sessions` row as sent to Supabase (spec §24.3). */
export interface SessionRow {
  client_id: string;
  app: string;
  app_version: string;
  device: string;
  task: string;
  tags: string[];
  kind: 'focus' | 'break';
  outcome: Outcome;
  started_at: string;
  ended_at: string;
  planned_s: number | null;
}

/** Whether an entry may be logged at all: timer entries with at least 30 s of work (spec §24.4). */
export function isLoggable(entry: Entry): boolean {
  return entry.source === 'timer' && workedSeconds(entry) >= MIN_LOGGED_SECONDS;
}

/** Outcome of a session that reached `done`: ended before its planned work time → `stopped`. */
export function doneOutcome(entry: Entry, plannedSec: number): Outcome {
  // Tolerate the rounding of `planned` after „+5 min skupienia”.
  return workedSeconds(entry) >= plannedSec - 1 ? 'continued' : 'stopped';
}

/** Maps an entry to a log row (spec §24.3). */
export function entryToRow(
  entry: Entry,
  outcome: Outcome,
  plannedSec: number | null,
  appVersion: string,
): SessionRow {
  const isBreak = entry.kind === 'break';
  const projectName = entry.projectName.trim();
  const intent = entry.intent.trim();
  return {
    client_id: LOG_CLIENT_ID_PREFIX + entry.id,
    app: LOG_APP,
    app_version: appVersion,
    device: LOG_DEVICE,
    task: isBreak ? BREAK_TASK : intent || projectName || FALLBACK_TASK,
    tags: !isBreak && projectName !== '' ? [projectName] : [],
    kind: entry.kind,
    outcome,
    started_at: new Date(entry.start).toISOString(),
    ended_at: new Date(entry.end - entry.pausedMs).toISOString(),
    planned_s: plannedSec,
  };
}

/** What the timer decided to log for one transition (spec §24.4). */
export interface LogIntent {
  /** The final entry when it is known right away; otherwise it has to be looked up by `entryId`. */
  entry: Entry | null;
  entryId: string;
  /** `null`: derive it from the entry with `doneOutcome`. */
  outcome: Outcome | null;
  plannedSec: number | null;
}

/**
 * Decides whether a timer transition makes an entry final and so creates a log row (spec §24.4).
 * `previous` and `next` are the states around the transition.
 */
export function logIntentFor(
  previous: AppState,
  next: AppState,
  action: TimerAction,
  effects: Effects,
): LogIntent | null {
  const added = effects.addEntry;
  if (added !== undefined) {
    if (added.kind === 'break' && action.type === 'endBreak') {
      return { entry: added, entryId: added.id, outcome: 'continued', plannedSec: previous.brkLen };
    }
    // A pause that reached 60 min ends the session by itself and goes straight to `idle`.
    if (added.kind === 'focus' && next.phase === 'idle') {
      return { entry: added, entryId: added.id, outcome: 'interrupted', plannedSec: previous.planned };
    }
    return null;
  }
  const leavesDone =
    previous.phase === 'done' && (action.type === 'startBreak' || action.type === 'skipBreak');
  if (leavesDone && previous.doneEntryId !== null) {
    return { entry: null, entryId: previous.doneEntryId, outcome: null, plannedSec: previous.planned };
  }
  return null;
}

/** Resolves an intent against its entry into a row; `null` when nothing should be logged. */
export function rowForIntent(
  intent: LogIntent,
  entry: Entry | undefined,
  appVersion: string,
): SessionRow | null {
  if (entry === undefined || !isLoggable(entry)) return null;
  const outcome = intent.outcome ?? doneOutcome(entry, intent.plannedSec ?? 0);
  return entryToRow(entry, outcome, intent.plannedSec, appVersion);
}

/** Queue of rows waiting for the server, plus the time of the last successful write (spec §24.2). */
export interface SyncQueue {
  records: SessionRow[];
  /** ms epoch */
  lastSyncAt: number | null;
}

export type QueueAction =
  | { type: 'enqueue'; row: SessionRow }
  /** The server stored the row (HTTP 201) or already had it (HTTP 409). */
  | { type: 'sent'; clientId: string };

export function emptyQueue(): SyncQueue {
  return { records: [], lastSyncAt: null };
}

/** `(queue, action, now) → queue`; the oldest record is always first. */
export function reduceQueue(queue: SyncQueue, action: QueueAction, now: number): SyncQueue {
  switch (action.type) {
    case 'enqueue':
      if (queue.records.some((r) => r.client_id === action.row.client_id)) return queue;
      return { ...queue, records: [...queue.records, action.row] };
    case 'sent':
      return {
        records: queue.records.filter((r) => r.client_id !== action.clientId),
        lastSyncAt: now,
      };
  }
}

/** Text of the status line under the backup buttons (spec §24.6). `hhmm` formats the last write. */
export function syncStatusText(queue: SyncQueue, hhmm: (ms: number) => string): string {
  if (queue.records.length > 0) return `Do zapisania: ${queue.records.length}`;
  const base = 'Sesje zapisują się w Radek Lab';
  return queue.lastSyncAt === null ? base : `${base} · ostatni zapis ${hhmm(queue.lastSyncAt)}`;
}
