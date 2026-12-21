import { describe, expect, it } from 'vitest';
import type { Entry } from './entry';
import {
  emptyQueue,
  entryToRow,
  isLoggable,
  logIntentFor,
  reduceQueue,
  rowForIntent,
  syncStatusText,
  type SessionRow,
} from './sessionLog';
import { createDefaultState, type AppState } from './state';
import { timerMachine, type TimerAction } from './timerMachine';

const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 11, 9, 0, 0);
const VERSION = '2026-12-21';

function entry(patch: Partial<Entry> = {}): Entry {
  return {
    id: 'e1',
    kind: 'focus',
    start: T0,
    end: T0 + 25 * MIN,
    pausedMs: 0,
    projectId: 'youtube',
    projectName: 'Kanał YouTube',
    projectColor: '#f2801f',
    intent: 'Napisać rozdział',
    source: 'timer',
    createdAt: T0,
    updatedAt: T0,
    ...patch,
  };
}

describe('entryToRow (§24.3)', () => {
  it('maps a focus entry with intent', () => {
    expect(entryToRow(entry(), 'continued', 1500, VERSION)).toEqual({
      client_id: 'sf-e1',
      app: 'satisfaction-web',
      app_version: VERSION,
      device: 'mac',
      task: 'Napisać rozdział',
      tags: ['Kanał YouTube'],
      kind: 'focus',
      outcome: 'continued',
      started_at: '2026-12-11T09:00:00.000Z',
      ended_at: '2026-12-11T09:25:00.000Z',
      planned_s: 1500,
    });
  });

  it('uses the project name as task when the intent is empty', () => {
    expect(entryToRow(entry({ intent: '' }), 'continued', 1500, VERSION).task).toBe('Kanał YouTube');
  });

  it('maps a break with the task „Przerwa” and no tags', () => {
    const row = entryToRow(
      entry({ id: 'b1', kind: 'break', projectId: null, projectName: '', intent: '', end: T0 + 5 * MIN }),
      'continued',
      300,
      VERSION,
    );
    expect(row.task).toBe('Przerwa');
    expect(row.tags).toEqual([]);
    expect(row.kind).toBe('break');
    expect(row.client_id).toBe('sf-b1');
    expect(row.planned_s).toBe(300);
  });

  it('subtracts pauses from ended_at so duration equals the worked time', () => {
    const row = entryToRow(entry({ pausedMs: 10 * MIN }), 'continued', 1500, VERSION);
    expect(row.started_at).toBe('2026-12-11T09:00:00.000Z');
    expect(row.ended_at).toBe('2026-12-11T09:15:00.000Z');
  });

  it('never sends a note, id, duration_s or created_at', () => {
    const keys = Object.keys(entryToRow(entry(), 'continued', null, VERSION));
    expect(keys).not.toEqual(expect.arrayContaining(['note']));
    expect(keys).not.toEqual(expect.arrayContaining(['id']));
    expect(keys).not.toEqual(expect.arrayContaining(['duration_s']));
    expect(keys).not.toEqual(expect.arrayContaining(['created_at']));
  });
});

describe('isLoggable', () => {
  it('rejects entries under 30 s of work and manual entries', () => {
    expect(isLoggable(entry({ end: T0 + 29_000 }))).toBe(false);
    expect(isLoggable(entry({ end: T0 + 40_000, pausedMs: 11_000 }))).toBe(false);
    expect(isLoggable(entry({ end: T0 + 30_000 }))).toBe(true);
    expect(isLoggable(entry({ source: 'manual' }))).toBe(false);
  });
});

function idleState(patch: Partial<AppState> = {}): AppState {
  return { ...createDefaultState(), intent: 'Napisać rozdział', pid: 'youtube', dur: 1500, ...patch };
}

let counter = 0;
const newId = (): string => `id-${++counter}`;

/** Runs one action and returns the rows that would be queued (resolving looked-up entries). */
function logged(
  previous: AppState,
  action: TimerAction,
  now: number,
  stored: Entry[] = [],
): { next: AppState; rows: SessionRow[] } {
  const { state, effects } = timerMachine(previous, action, now, newId);
  const intent = logIntentFor(previous, state, action, effects);
  if (intent === null) return { next: state, rows: [] };
  const found = intent.entry ?? stored.find((e) => e.id === intent.entryId);
  const row = rowForIntent(intent, found, VERSION);
  return { next: state, rows: row === null ? [] : [row] };
}

function run(): AppState {
  return timerMachine(idleState(), { type: 'start' }, T0, newId).state;
}

describe('log intent per §24.4', () => {
  it('session reaching zero, then leaving done by a break → continued', () => {
    const done = timerMachine(run(), { type: 'tick' }, T0 + 25 * MIN, newId);
    expect(logIntentFor(run(), done.state, { type: 'tick' }, done.effects)).toBeNull();
    const stored = done.effects.addEntry as Entry;
    const out = logged(done.state, { type: 'startBreak' }, T0 + 26 * MIN, [stored]);
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]).toMatchObject({ kind: 'focus', outcome: 'continued', planned_s: 1500 });
  });

  it('a session paused and resumed before reaching zero → continued', () => {
    const paused = timerMachine(run(), { type: 'pause' }, T0 + 5 * MIN, newId).state;
    const resumed = timerMachine(paused, { type: 'resume' }, T0 + 8 * MIN, newId).state;
    const done = timerMachine(resumed, { type: 'tick' }, T0 + 28 * MIN, newId);
    const stored = done.effects.addEntry as Entry;
    expect(stored.pausedMs).toBe(3 * MIN);
    const out = logged(done.state, { type: 'skipBreak' }, T0 + 29 * MIN, [stored]);
    expect(out.rows[0]).toMatchObject({ outcome: 'continued', planned_s: 1500 });
  });

  it('also when the break is skipped', () => {
    const done = timerMachine(run(), { type: 'tick' }, T0 + 25 * MIN, newId);
    const out = logged(done.state, { type: 'skipBreak' }, T0 + 26 * MIN, [done.effects.addEntry as Entry]);
    expect(out.rows[0]).toMatchObject({ outcome: 'continued' });
  });

  it('„Zakończ wcześniej i zapisz” → stopped', () => {
    const done = timerMachine(run(), { type: 'endEarly' }, T0 + 10 * MIN, newId);
    expect(logIntentFor(run(), done.state, { type: 'endEarly' }, done.effects)).toBeNull();
    const out = logged(done.state, { type: 'skipBreak' }, T0 + 11 * MIN, [done.effects.addEntry as Entry]);
    expect(out.rows[0]).toMatchObject({ kind: 'focus', outcome: 'stopped', planned_s: 1500 });
    expect(out.rows[0].ended_at).toBe('2026-12-11T09:10:00.000Z');
  });

  it('a 60 min pause → interrupted, at once, ended where the pause began', () => {
    const paused = timerMachine(run(), { type: 'pause' }, T0 + 10 * MIN, newId).state;
    const out = logged(paused, { type: 'tick' }, T0 + 70 * MIN);
    expect(out.next.phase).toBe('idle');
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]).toMatchObject({ outcome: 'interrupted', ended_at: '2026-12-11T09:10:00.000Z' });
  });

  it('„Zacznij nową sesję” saves the break → continued, planned from the break length', () => {
    const brk = timerMachine(idleState(), { type: 'startBreak' }, T0, newId).state;
    const out = logged(brk, { type: 'endBreak' }, T0 + 6 * MIN);
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]).toMatchObject({ kind: 'break', outcome: 'continued', planned_s: 300 });
  });

  it('„+5 min skupienia” logs nothing; the final longer entry gives exactly one row', () => {
    const done = timerMachine(run(), { type: 'tick' }, T0 + 25 * MIN, newId);
    const plus = logged(done.state, { type: 'plusFiveFocus' }, T0 + 26 * MIN);
    expect(plus.rows).toEqual([]);
    const done2 = timerMachine(plus.next, { type: 'tick' }, T0 + 31 * MIN, newId);
    const stored = done2.effects.addEntry as Entry;
    const out = logged(done2.state, { type: 'startBreak' }, T0 + 32 * MIN, [stored]);
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]).toMatchObject({ outcome: 'continued', client_id: `sf-${stored.id}` });
    expect(out.rows[0].ended_at).toBe('2026-12-11T09:31:00.000Z');
  });

  it('„Przerwij bez zapisu” and skipping a break without a session log nothing', () => {
    expect(logged(run(), { type: 'abort' }, T0 + MIN).rows).toEqual([]);
    expect(logged(idleState(), { type: 'startBreak' }, T0).rows).toEqual([]);
  });

  it('an entry under 30 s of work is not logged', () => {
    const done = timerMachine(run(), { type: 'endEarly' }, T0 + 20_000, newId);
    const out = logged(done.state, { type: 'skipBreak' }, T0 + 30_000, [done.effects.addEntry as Entry]);
    expect(out.rows).toEqual([]);
  });
});

describe('queue reducer', () => {
  const row = (id: string): SessionRow => entryToRow(entry({ id }), 'continued', 1500, VERSION);

  it('keeps rows oldest first and ignores duplicates', () => {
    let q = reduceQueue(emptyQueue(), { type: 'enqueue', row: row('a') }, 1);
    q = reduceQueue(q, { type: 'enqueue', row: row('b') }, 2);
    q = reduceQueue(q, { type: 'enqueue', row: row('a') }, 3);
    expect(q.records.map((r) => r.client_id)).toEqual(['sf-a', 'sf-b']);
  });

  it('removes a sent row and remembers the time', () => {
    let q = reduceQueue(emptyQueue(), { type: 'enqueue', row: row('a') }, 1);
    q = reduceQueue(q, { type: 'sent', clientId: 'sf-a' }, 99);
    expect(q).toEqual({ records: [], lastSyncAt: 99 });
  });
});

describe('syncStatusText (§24.6)', () => {
  const hhmm = (): string => '14:05';
  it('shows the pending count', () => {
    const q = reduceQueue(emptyQueue(), { type: 'enqueue', row: entryToRow(entry(), 'continued', 1, VERSION) }, 1);
    expect(syncStatusText(q, hhmm)).toBe('Do zapisania: 1');
  });
  it('shows the last write once the queue is empty', () => {
    expect(syncStatusText({ records: [], lastSyncAt: 5 }, hhmm)).toBe(
      'Sesje zapisują się w Radek Lab · ostatni zapis 14:05',
    );
  });
  it('omits the time before any write', () => {
    expect(syncStatusText(emptyQueue(), hhmm)).toBe('Sesje zapisują się w Radek Lab');
  });
});
