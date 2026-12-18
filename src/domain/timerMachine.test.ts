import { describe, expect, it } from 'vitest';
import { MAX_ENTRY_MS } from './entry';
import { createDefaultState, type AppState } from './state';
import {
  ABORT_CONFIRM_MS,
  MAX_PAUSE_MS,
  idleDurationSec,
  isAbortArmed,
  projectedEnd,
  remainingMs,
  resume,
  timerMachine,
  type TimerAction,
  type Transition,
} from './timerMachine';

const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 11, 9, 0, 0);

function ids(): () => string {
  let n = 0;
  return () => `id-${++n}`;
}

function idle(patch: Partial<AppState> = {}): AppState {
  return { ...createDefaultState(), intent: 'Napisać rozdział', ...patch };
}

function step(state: AppState, action: TimerAction, now: number): Transition {
  return timerMachine(state, action, now, ids());
}

/** Starts a session of `minutes` at T0. */
function started(minutes = 45, patch: Partial<AppState> = {}): AppState {
  return step(idle({ dur: minutes * 60, ...patch }), { type: 'start' }, T0).state;
}

describe('start', () => {
  it('stores runStart, runEnd, planned, intent and pid with pausedTotal = 0', () => {
    const s = idle({ dur: 1500, pid: 'youtube', pausedTotal: 999, remN: 3 });
    const { state, effects } = step(s, { type: 'start' }, T0);
    expect(state.phase).toBe('run');
    expect(state.runStart).toBe(T0);
    expect(state.runEnd).toBe(T0 + 25 * MIN);
    expect(state.planned).toBe(1500);
    expect(state.intent).toBe('Napisać rozdział');
    expect(state.pid).toBe('youtube');
    expect(state.pausedTotal).toBe(0);
    expect(state.paused).toBeNull();
    expect(state.doneEntryId).toBeNull();
    expect(state.remN).toBe(0);
    expect(effects).toEqual({});
  });

  it('uses the end lock and clears it', () => {
    const s = idle({ dur: 2700, endLock: T0 + 20 * MIN });
    const { state } = step(s, { type: 'start' }, T0);
    expect(state.planned).toBe(1200);
    expect(state.runEnd).toBe(T0 + 20 * MIN);
    expect(state.endLock).toBeNull();
  });

  it('ignores an end lock less than a minute ahead', () => {
    expect(idleDurationSec(idle({ dur: 600, endLock: T0 + 30_000 }), T0)).toBe(600);
  });

  it('is a no-op outside idle', () => {
    const s = started();
    expect(step(s, { type: 'start' }, T0 + MIN).state).toBe(s);
  });
});

describe('pause and resume', () => {
  it('freezes the remaining time and moves the projected end live', () => {
    const s = step(started(45), { type: 'pause' }, T0 + 10 * MIN).state;
    expect(s.paused).toBe(T0 + 10 * MIN);
    expect(remainingMs(s, T0 + 20 * MIN)).toBe(35 * MIN);
    expect(projectedEnd(s, T0 + 20 * MIN)).toBe(T0 + 55 * MIN);
  });

  it('resume shifts the end by the pause and adds it to pausedTotal', () => {
    let s = started(45);
    s = step(s, { type: 'pause' }, T0 + 10 * MIN).state;
    s = step(s, { type: 'resume' }, T0 + 15 * MIN).state;
    expect(s.paused).toBeNull();
    expect(s.runEnd).toBe(T0 + 50 * MIN);
    expect(s.pausedTotal).toBe(5 * MIN);
    s = step(s, { type: 'pause' }, T0 + 20 * MIN).state;
    s = step(s, { type: 'resume' }, T0 + 23 * MIN).state;
    expect(s.runEnd).toBe(T0 + 53 * MIN);
    expect(s.pausedTotal).toBe(8 * MIN);
  });

  it('double pause and resume without pause are no-ops', () => {
    const s = started();
    expect(step(s, { type: 'resume' }, T0 + MIN).state).toBe(s);
    const p = step(s, { type: 'pause' }, T0 + MIN).state;
    expect(step(p, { type: 'pause' }, T0 + 2 * MIN).state).toBe(p);
  });
});

describe('„+5”', () => {
  it('adds 5 min to the session and moves the end immediately', () => {
    const { state, effects } = step(started(45), { type: 'plusFive' }, T0 + MIN);
    expect(state.planned).toBe(50 * 60);
    expect(state.runEnd).toBe(T0 + 50 * MIN);
    expect(effects).toEqual({});
  });

  it('works while paused', () => {
    let s = step(started(45), { type: 'pause' }, T0 + 10 * MIN).state;
    s = step(s, { type: 'plusFive' }, T0 + 12 * MIN).state;
    s = step(s, { type: 'resume' }, T0 + 14 * MIN).state;
    expect(s.runEnd).toBe(T0 + 54 * MIN);
  });
});

describe('§14.2: session reaches zero', () => {
  it('writes a focus entry with start = runStart, end = runEnd, pausedMs = pausedTotal', () => {
    let s = started(45);
    s = step(s, { type: 'pause' }, T0 + 10 * MIN).state;
    s = step(s, { type: 'resume' }, T0 + 17 * MIN).state;
    expect(step(s, { type: 'tick' }, T0 + 52 * MIN - 1).state.phase).toBe('run');

    const focusDoubler = createDefaultState().projects.find((p) => p.id === 'focus-doubler');
    expect(focusDoubler).toBeDefined();

    const { state, effects } = step(s, { type: 'tick' }, T0 + 52 * MIN);
    expect(state.phase).toBe('done');
    expect(state.doneAt).toBe(T0 + 52 * MIN);
    expect(effects.addEntry).toEqual({
      id: 'id-1',
      kind: 'focus',
      start: T0,
      end: T0 + 52 * MIN,
      pausedMs: 7 * MIN,
      projectId: 'focus-doubler',
      projectName: 'Focus Doubler',
      projectColor: focusDoubler?.color,
      intent: 'Napisać rozdział',
      source: 'timer',
      createdAt: T0 + 52 * MIN,
      updatedAt: T0 + 52 * MIN,
    });
    expect(state.doneEntryId).toBe('id-1');
    expect(effects.deleteEntryId).toBeUndefined();
  });

  it('catches up through any action, not only ticks', () => {
    const { state, effects } = step(started(1), { type: 'plusFive' }, T0 + 2 * MIN);
    expect(state.phase).toBe('done');
    expect(state.planned).toBe(60);
    expect(effects.addEntry?.end).toBe(T0 + MIN);
  });
});

describe('§14.2: „Zakończ wcześniej i zapisz”', () => {
  it('writes the entry with end = now and enters done', () => {
    let s = started(45);
    s = step(s, { type: 'pause' }, T0 + 5 * MIN).state;
    s = step(s, { type: 'resume' }, T0 + 8 * MIN).state;
    const { state, effects } = step(s, { type: 'endEarly' }, T0 + 20 * MIN);
    expect(effects.addEntry).toMatchObject({ start: T0, end: T0 + 20 * MIN, pausedMs: 3 * MIN });
    expect(state.phase).toBe('done');
    expect(state.doneAt).toBe(T0 + 20 * MIN);
    expect(state.doneEntryId).toBe(effects.addEntry?.id);
  });

  it('counts the running pause into pausedMs when ended during a pause', () => {
    let s = started(45);
    s = step(s, { type: 'pause' }, T0 + 10 * MIN).state;
    const { state, effects } = step(s, { type: 'endEarly' }, T0 + 25 * MIN);
    expect(effects.addEntry).toMatchObject({ start: T0, end: T0 + 25 * MIN, pausedMs: 15 * MIN });
    expect(state.paused).toBeNull();
    expect(state.pausedTotal).toBe(15 * MIN);
  });
});

describe('§14.2: session ended while the app was closed', () => {
  it('resume writes the entry with end = runEnd, not the reopening time', () => {
    const s = started(45);
    const reopen = T0 + 5 * 60 * MIN;
    const { state, effects } = resume(s, reopen, ids());
    expect(effects.addEntry).toMatchObject({ start: T0, end: T0 + 45 * MIN, pausedMs: 0 });
    expect(effects.addEntry?.createdAt).toBe(reopen);
    expect(state.phase).toBe('done');
    expect(state.doneAt).toBe(T0 + 45 * MIN);
  });

  it('resume of a still running session changes nothing', () => {
    const s = started(45);
    expect(resume(s, T0 + 10 * MIN, ids())).toEqual({ state: s, effects: {} });
  });
});

describe('§14.2: pause reaches 60 min', () => {
  function pausedAt(minute: number): AppState {
    let s = started(45);
    s = step(s, { type: 'pause' }, T0 + 5 * MIN).state;
    s = step(s, { type: 'resume' }, T0 + 7 * MIN).state;
    return step(s, { type: 'pause' }, T0 + minute * MIN).state;
  }

  it('ends the session with end = paused, phase idle, intent kept, no doneEntryId', () => {
    const s = pausedAt(20);
    expect(step(s, { type: 'tick' }, T0 + 20 * MIN + MAX_PAUSE_MS - 1).state.phase).toBe('run');

    const { state, effects } = step(s, { type: 'tick' }, T0 + 20 * MIN + MAX_PAUSE_MS);
    expect(effects.addEntry).toMatchObject({
      kind: 'focus',
      start: T0,
      end: T0 + 20 * MIN,
      pausedMs: 2 * MIN,
      source: 'timer',
    });
    expect(state.phase).toBe('idle');
    expect(state.doneEntryId).toBeNull();
    expect(state.doneAt).toBeNull();
    expect(state.intent).toBe('Napisać rozdział');
    expect(state.runStart).toBeNull();
    expect(state.runEnd).toBeNull();
    expect(state.paused).toBeNull();
  });

  it('also ends when the 60 min passed while the app was closed', () => {
    const { state, effects } = resume(pausedAt(20), T0 + 30 * 60 * MIN, ids());
    expect(effects.addEntry).toMatchObject({ start: T0, end: T0 + 20 * MIN, pausedMs: 2 * MIN });
    expect(state.phase).toBe('idle');
  });

  it('a pause wins over the original end time when the app was closed', () => {
    // Paused at 20 min of a 45 min session; reopened after the original end but before 60 min.
    const { state, effects } = resume(pausedAt(20), T0 + 70 * MIN, ids());
    expect(state.phase).toBe('run');
    expect(effects).toEqual({});
  });

  it('pressing „Wznów” after 60 min still saves with end = paused', () => {
    const { state, effects } = step(pausedAt(20), { type: 'resume' }, T0 + 90 * MIN);
    expect(effects.addEntry?.end).toBe(T0 + 20 * MIN);
    expect(state.phase).toBe('idle');
  });
});

describe('§14.2: „Przerwij bez zapisu”', () => {
  it('returns to idle without an entry, intent kept', () => {
    let s = started(45);
    s = step(s, { type: 'pause' }, T0 + 5 * MIN).state;
    const { state, effects } = step(s, { type: 'abort' }, T0 + 6 * MIN);
    expect(effects).toEqual({});
    expect(state.phase).toBe('idle');
    expect(state.runStart).toBeNull();
    expect(state.paused).toBeNull();
    expect(state.pausedTotal).toBe(0);
    expect(state.intent).toBe('Napisać rozdział');
  });

  it('the first click is armed for 3 s', () => {
    expect(isAbortArmed(null, T0)).toBe(false);
    expect(isAbortArmed(T0, T0)).toBe(true);
    expect(isAbortArmed(T0, T0 + ABORT_CONFIRM_MS - 1)).toBe(true);
    expect(isAbortArmed(T0, T0 + ABORT_CONFIRM_MS)).toBe(false);
    expect(isAbortArmed(T0, T0 - 1)).toBe(false);
  });
});

describe('entry invariants', () => {
  it('pausedMs is the sum of all pauses', () => {
    let s = started(30);
    const pauses: [number, number][] = [
      [2, 4],
      [10, 21],
      [25, 26],
    ];
    for (const [a, b] of pauses) {
      s = step(s, { type: 'pause' }, T0 + a * MIN).state;
      s = step(s, { type: 'resume' }, T0 + b * MIN).state;
    }
    const { effects } = step(s, { type: 'tick' }, T0 + 60 * MIN);
    expect(effects.addEntry).toMatchObject({ start: T0, end: T0 + 44 * MIN, pausedMs: 14 * MIN });
  });

  it('a timer entry is never longer than 12 h', () => {
    // 180 min session, many 59 min pauses and „+5” clicks push the end far beyond 12 h.
    let s = started(180);
    let t = T0;
    for (let i = 0; i < 15; i++) {
      t += MIN;
      s = step(s, { type: 'pause' }, t).state;
      t += 59 * MIN;
      s = step(s, { type: 'resume' }, t).state;
      s = step(s, { type: 'plusFive' }, t).state;
    }
    const { effects } = step(s, { type: 'tick' }, (s.runEnd ?? 0) + 1);
    const entry = effects.addEntry;
    expect(entry).toBeDefined();
    if (entry === undefined) return;
    expect(entry.end - entry.start).toBeLessThanOrEqual(MAX_ENTRY_MS);
    expect(entry.pausedMs).toBeLessThanOrEqual(entry.end - entry.start);
  });

  it('writes no entry for a session of zero length', () => {
    const s = started(45);
    const { state, effects } = step(s, { type: 'endEarly' }, T0);
    expect(effects).toEqual({});
    expect(state.phase).toBe('done');
    expect(state.doneEntryId).toBeNull();
  });

  it('uses empty snapshots when the selected project is missing', () => {
    const s = started(1, { pid: 'gone' });
    const { effects } = step(s, { type: 'tick' }, T0 + MIN);
    expect(effects.addEntry).toMatchObject({ projectId: 'gone', projectName: '', projectColor: '' });
  });
});

describe('outside run', () => {
  it('run actions in idle are no-ops', () => {
    const s = idle();
    for (const type of ['pause', 'resume', 'plusFive', 'endEarly', 'abort', 'tick'] as const) {
      expect(step(s, { type }, T0)).toEqual({ state: s, effects: {} });
    }
    expect(remainingMs(s, T0)).toBe(0);
    expect(projectedEnd(s, T0)).toBeNull();
  });
});

/** Session of 45 min that reached zero: `done`, entry `id-1`. */
function doneAtZero(): AppState {
  return step(started(45), { type: 'tick' }, T0 + 45 * MIN).state;
}

describe('§11: „+5 min skupienia”', () => {
  it('deletes the entry and returns to run with the same runStart and pausedTotal', () => {
    const d = doneAtZero();
    expect(d.phase).toBe('done');
    const now = T0 + 52 * MIN;
    const { state, effects } = step(d, { type: 'plusFiveFocus' }, now);
    expect(effects).toEqual({ deleteEntryId: 'id-1' });
    expect(state.phase).toBe('run');
    expect(state.runStart).toBe(T0);
    expect(state.pausedTotal).toBe(0);
    expect(state.runEnd).toBe(now + 5 * MIN);
    expect(state.planned).toBe(57 * 60);
    expect(state.doneEntryId).toBeNull();
    expect(state.doneAt).toBeNull();
  });

  it('without an entry does not touch the history', () => {
    const d = { ...doneAtZero(), doneEntryId: null };
    const { state, effects } = step(d, { type: 'plusFiveFocus' }, T0 + 46 * MIN);
    expect(effects).toEqual({});
    expect(state.phase).toBe('run');
  });

  it('the single entry at the final end covers everything', () => {
    const now = T0 + 50 * MIN;
    const run = step(doneAtZero(), { type: 'plusFiveFocus' }, now).state;
    const { state, effects } = step(run, { type: 'tick' }, now + 5 * MIN);
    expect(state.phase).toBe('done');
    expect(effects.addEntry?.start).toBe(T0);
    expect(effects.addEntry?.end).toBe(now + 5 * MIN);
  });

  it('is a no-op outside done', () => {
    const s = started();
    expect(step(s, { type: 'plusFiveFocus' }, T0 + MIN)).toEqual({ state: s, effects: {} });
  });
});

describe('§11: time over plan in done', () => {
  it('does not reach the history when going to break or skipping', () => {
    const d = doneAtZero();
    const later = T0 + 70 * MIN;
    expect(step(d, { type: 'tick' }, later)).toEqual({ state: d, effects: {} });
    expect(step(d, { type: 'startBreak' }, later).effects).toEqual({});
    expect(step(d, { type: 'skipBreak' }, later).effects).toEqual({});
  });
});

describe('„Pomiń przerwę”', () => {
  it('goes to idle, keeps the intent, writes nothing', () => {
    const { state, effects } = step(doneAtZero(), { type: 'skipBreak' }, T0 + 50 * MIN);
    expect(state.phase).toBe('idle');
    expect(state.intent).toBe('Napisać rozdział');
    expect(state.runStart).toBeNull();
    expect(state.doneEntryId).toBeNull();
    expect(effects).toEqual({});
  });

  it('is a no-op in idle', () => {
    const s = idle();
    expect(step(s, { type: 'skipBreak' }, T0)).toEqual({ state: s, effects: {} });
  });
});

describe('§12: break', () => {
  const B0 = T0 + 50 * MIN;

  function inBreak(): AppState {
    return step(doneAtZero(), { type: 'startBreak' }, B0).state;
  }

  it('starts from done', () => {
    const s = inBreak();
    expect(s.phase).toBe('break');
    expect(s.brkStart).toBe(B0);
    expect(s.brkLen).toBe(300);
    expect(s.brkRang).toBe(false);
    expect(s.runStart).toBeNull();
    expect(s.doneEntryId).toBeNull();
  });

  it('starts from idle (cup button)', () => {
    const { state, effects } = step(idle(), { type: 'startBreak' }, B0);
    expect(state.phase).toBe('break');
    expect(state.brkStart).toBe(B0);
    expect(effects).toEqual({});
  });

  it('cannot start during run', () => {
    const s = started();
    expect(step(s, { type: 'startBreak' }, T0 + MIN).state).toBe(s);
  });

  it('„+5 min przerwy” within plan adds 5 min and re-arms the bell', () => {
    const s = { ...inBreak(), brkRang: true };
    const next = step(s, { type: 'plusFiveBreak' }, B0 + 2 * MIN).state;
    expect(next.brkLen).toBe(600);
    expect(next.brkRang).toBe(false);
  });

  it('„+5 min przerwy” over plan counts from elapsed time rounded up', () => {
    const s = { ...inBreak(), brkRang: true };
    const next = step(s, { type: 'plusFiveBreak' }, B0 + 5 * MIN + 1000).state;
    expect(next.brkLen).toBe(11 * 60);
    expect(next.brkRang).toBe(false);
  });

  it('„Zacznij nową sesję” writes a break entry and keeps the intent', () => {
    const { state, effects } = step(inBreak(), { type: 'endBreak' }, B0 + 7 * MIN);
    expect(state.phase).toBe('idle');
    expect(state.intent).toBe('Napisać rozdział');
    expect(state.brkStart).toBeNull();
    expect(effects.addEntry).toMatchObject({
      kind: 'break',
      start: B0,
      end: B0 + 7 * MIN,
      pausedMs: 0,
      projectId: null,
      projectName: '',
      projectColor: '',
      source: 'timer',
    });
  });

  it('a break over 60 min is saved as 60 min', () => {
    const { effects } = step(inBreak(), { type: 'endBreak' }, B0 + 3 * 60 * MIN);
    expect(effects.addEntry?.end).toBe(B0 + 60 * MIN);
  });

  it('run actions and tick are no-ops in break', () => {
    const s = inBreak();
    expect(step(s, { type: 'tick' }, B0 + MIN)).toEqual({ state: s, effects: {} });
    expect(step(s, { type: 'plusFive' }, B0 + MIN)).toEqual({ state: s, effects: {} });
  });

  it('tick at the end of the break marks the chime as played, once', () => {
    const s = inBreak();
    expect(step(s, { type: 'tick' }, B0 + 5 * MIN - 1).state).toBe(s);
    const rang = step(s, { type: 'tick' }, B0 + 5 * MIN).state;
    expect(rang.brkRang).toBe(true);
    expect(rang.phase).toBe('break');
    expect(step(rang, { type: 'tick' }, B0 + 6 * MIN).state).toBe(rang);
  });

  it('endBreak and plusFiveBreak are no-ops outside break', () => {
    const s = idle();
    expect(step(s, { type: 'endBreak' }, T0)).toEqual({ state: s, effects: {} });
    expect(step(s, { type: 'plusFiveBreak' }, T0)).toEqual({ state: s, effects: {} });
  });
});
