import { MAX_ENTRY_MS, type Entry } from './entry';
import type { AppState } from './state';

/** A single pause may last at most this long before the session ends by itself (spec §9). */
export const MAX_PAUSE_MS = 60 * 60 * 1000;
/** „+5” in `run` adds this many seconds to the session (spec §9). */
export const PLUS_FIVE_SEC = 5 * 60;
/** How long „Przerwij bez zapisu” stays armed after the first click (spec §9). */
export const ABORT_CONFIRM_MS = 3000;
/** Below this many seconds an end lock is dropped and the manual duration returns (spec §7). */
const MIN_LOCK_MS = 60 * 1000;
/** A break always lasts 5 minutes and „+5 min przerwy” adds 5 more (spec §12). */
export const BREAK_SEC = 5 * 60;
/** A saved break entry is capped at this length (spec §14.2). */
export const MAX_BREAK_MS = 60 * 60 * 1000;

export type RunAction =
  /** „Rozpocznij sesję” in `idle`. */
  | { type: 'start' }
  /** „Pauza”. */
  | { type: 'pause' }
  /** „Wznów”. */
  | { type: 'resume' }
  /** „+5” next to the time. */
  | { type: 'plusFive' }
  /** „Zakończ wcześniej i zapisz”. */
  | { type: 'endEarly' }
  /** Second click of „Przerwij bez zapisu” within the confirmation window. */
  | { type: 'abort' }
  /** Clock tick or app reopened: catches up with time that has passed. */
  | { type: 'tick' };

export type DoneBreakAction =
  /** „+5 min skupienia” in `done`: the session continues for 5 more minutes. */
  | { type: 'plusFiveFocus' }
  /** „Przerwa 5 min” in `done`, or the cup button in `idle`. */
  | { type: 'startBreak' }
  /** „Pomiń przerwę” in `done`. */
  | { type: 'skipBreak' }
  /** „+5 min przerwy” in `break`. */
  | { type: 'plusFiveBreak' }
  /** „Zacznij nową sesję” in `break`: saves the break and returns to `idle`. */
  | { type: 'endBreak' };

export type TimerAction = RunAction | DoneBreakAction;

/** Side effects for the caller to execute (history writes). */
export interface Effects {
  addEntry?: Entry;
  deleteEntryId?: string;
}

export interface Transition {
  state: AppState;
  effects: Effects;
}

/** Generates ids for new entries (e.g. `() => crypto.randomUUID()` outside the domain). */
export type IdGenerator = () => string;

const NO_EFFECTS: Effects = {};

/** Session length in seconds that `idle` currently shows: the end lock wins over `dur` (spec §7). */
export function idleDurationSec(state: AppState, now: number): number {
  if (state.endLock !== null && state.endLock - now >= MIN_LOCK_MS) {
    return Math.round((state.endLock - now) / 1000);
  }
  return state.dur;
}

/** Remaining session time in ms; frozen at the pause start while paused. */
export function remainingMs(state: AppState, now: number): number {
  if (state.phase !== 'run' || state.runEnd === null) return 0;
  const at = state.paused ?? now;
  return Math.max(0, state.runEnd - at);
}

/** Projected session end; while paused it moves forward live with the pause (spec §9). */
export function projectedEnd(state: AppState, now: number): number | null {
  if (state.phase !== 'run' || state.runEnd === null) return null;
  if (state.paused === null) return state.runEnd;
  return state.runEnd + Math.max(0, now - state.paused);
}

/** Whether a first click on „Przerwij bez zapisu” at `armedAt` is still armed at `now`. */
export function isAbortArmed(armedAt: number | null, now: number): boolean {
  return armedAt !== null && now >= armedAt && now - armedAt < ABORT_CONFIRM_MS;
}

/** Run phase state machine (spec §9, §14.2). Actions outside their phase are no-ops. */
export function timerMachine(
  state: AppState,
  action: TimerAction,
  now: number,
  newId: IdGenerator,
): Transition {
  if (action.type === 'start') return start(state, now);
  switch (action.type) {
    case 'plusFiveFocus':
      return plusFiveFocus(state, now);
    case 'startBreak':
      return startBreak(state, now);
    case 'skipBreak':
      return skipBreak(state);
    case 'plusFiveBreak':
      return plusFiveBreak(state, now);
    case 'endBreak':
      return endBreak(state, now, newId);
    case 'tick':
      if (state.phase === 'break') return breakTick(state, now);
      break;
    default:
      break;
  }
  if (state.phase !== 'run' || state.runStart === null || state.runEnd === null) {
    return unchanged(state);
  }
  // Catch up first, so no action acts on a session that has already ended.
  const caughtUp = catchUp(state, now, newId);
  if (caughtUp !== null) return caughtUp;

  switch (action.type) {
    case 'pause':
      if (state.paused !== null) return unchanged(state);
      return { state: { ...state, paused: now }, effects: NO_EFFECTS };
    case 'resume': {
      if (state.paused === null) return unchanged(state);
      const pause = Math.max(0, now - state.paused);
      return {
        state: {
          ...state,
          paused: null,
          runEnd: state.runEnd + pause,
          pausedTotal: state.pausedTotal + pause,
        },
        effects: NO_EFFECTS,
      };
    }
    case 'plusFive':
      return {
        state: {
          ...state,
          planned: state.planned + PLUS_FIVE_SEC,
          runEnd: state.runEnd + PLUS_FIVE_SEC * 1000,
        },
        effects: NO_EFFECTS,
      };
    case 'endEarly': {
      const pausedMs = state.pausedTotal + (state.paused === null ? 0 : Math.max(0, now - state.paused));
      return finish(state, now, pausedMs, now, newId);
    }
    case 'abort':
      return { state: clearRun(state), effects: NO_EFFECTS };
    case 'tick':
      return unchanged(state);
  }
}

/** Catches up after reopening the app or a missed tick (spec §14.2). */
export function resume(state: AppState, now: number, newId: IdGenerator): Transition {
  return timerMachine(state, { type: 'tick' }, now, newId);
}

/** „+5 min skupienia”: deletes the session entry and goes back to `run` (spec §11, §14.2). */
function plusFiveFocus(state: AppState, now: number): Transition {
  if (state.phase !== 'done' || state.runStart === null) return unchanged(state);
  const runEnd = now + PLUS_FIVE_SEC * 1000;
  const planned = Math.round((runEnd - state.runStart - state.pausedTotal) / 1000);
  return {
    state: {
      ...state,
      phase: 'run',
      runEnd,
      planned,
      paused: null,
      doneAt: null,
      doneEntryId: null,
    },
    effects: state.doneEntryId === null ? NO_EFFECTS : { deleteEntryId: state.doneEntryId },
  };
}

/** „Pomiń przerwę”: `done` → `idle`, nothing is written. */
function skipBreak(state: AppState): Transition {
  if (state.phase !== 'done') return unchanged(state);
  return { state: { ...clearRun(state), doneEntryId: null }, effects: NO_EFFECTS };
}

/** Enters `break` from `done` (dropping the session) or from `idle` (spec §12). */
function startBreak(state: AppState, now: number): Transition {
  if (state.phase !== 'done' && state.phase !== 'idle') return unchanged(state);
  return {
    state: {
      ...clearRun(state),
      doneEntryId: null,
      phase: 'break',
      brkStart: now,
      brkLen: BREAK_SEC,
      brkRang: false,
    },
    effects: NO_EFFECTS,
  };
}

/** „+5 min przerwy”: past the plan, counts from the elapsed time rounded up to a full minute. */
function plusFiveBreak(state: AppState, now: number): Transition {
  if (state.phase !== 'break' || state.brkStart === null) return unchanged(state);
  const elapsedMs = Math.max(0, now - state.brkStart);
  const base =
    elapsedMs > state.brkLen * 1000 ? Math.ceil(elapsedMs / MIN_LOCK_MS) * 60 : state.brkLen;
  return {
    state: { ...state, brkLen: base + BREAK_SEC, brkRang: false },
    effects: NO_EFFECTS,
  };
}

/** Planned end of the break, ms epoch; `null` outside `break` (spec §12). */
export function breakEnd(state: AppState): number | null {
  if (state.phase !== 'break' || state.brkStart === null) return null;
  return state.brkStart + state.brkLen * 1000;
}

/** Marks the break chime as played once the break reaches zero (`brkRang`, spec §12). */
function breakTick(state: AppState, now: number): Transition {
  const end = breakEnd(state);
  if (end === null || state.brkRang || now < end) return unchanged(state);
  return { state: { ...state, brkRang: true }, effects: NO_EFFECTS };
}

/** „Zacznij nową sesję”: saves the break (at most 60 min) and returns to `idle`. */
function endBreak(state: AppState, now: number, newId: IdGenerator): Transition {
  if (state.phase !== 'break' || state.brkStart === null) return unchanged(state);
  const end = Math.min(now, state.brkStart + MAX_BREAK_MS);
  const entry: Entry | null =
    end <= state.brkStart
      ? null
      : {
          id: newId(),
          kind: 'break',
          start: state.brkStart,
          end,
          pausedMs: 0,
          projectId: null,
          projectName: '',
          projectColor: '',
          intent: '',
          source: 'timer',
          createdAt: now,
          updatedAt: now,
        };
  return {
    state: { ...state, phase: 'idle', brkStart: null, brkLen: 0, brkRang: false },
    effects: entry === null ? NO_EFFECTS : { addEntry: entry },
  };
}

function start(state: AppState, now: number): Transition {
  if (state.phase !== 'idle') return unchanged(state);
  const planned = idleDurationSec(state, now);
  return {
    state: {
      ...state,
      phase: 'run',
      endLock: null,
      runStart: now,
      runEnd: now + planned * 1000,
      planned,
      paused: null,
      pausedTotal: 0,
      doneAt: null,
      doneEntryId: null,
      remN: 0,
    },
    effects: NO_EFFECTS,
  };
}

/** Ends the session if its time ran out or a pause reached 60 min; otherwise `null`. */
function catchUp(state: AppState, now: number, newId: IdGenerator): Transition | null {
  if (state.runStart === null || state.runEnd === null) return null;
  if (state.paused !== null) {
    if (now - state.paused < MAX_PAUSE_MS) return null;
    // Auto end after a 60 min pause: entry ends where the pause began, back to idle (spec §9).
    const entry = makeEntry(state, state.runStart, state.paused, state.pausedTotal, now, newId);
    return {
      state: { ...clearRun(state), doneEntryId: null },
      effects: entry === null ? NO_EFFECTS : { addEntry: entry },
    };
  }
  if (now < state.runEnd) return null;
  // Session reached zero (possibly while the app was closed): end = runEnd, not now.
  return finish(state, state.runEnd, state.pausedTotal, now, newId);
}

/** Normal end of the session: writes the entry and enters `done` (spec §11, §14.2). */
function finish(
  state: AppState,
  end: number,
  pausedMs: number,
  now: number,
  newId: IdGenerator,
): Transition {
  const runStart = state.runStart ?? end;
  const entry = makeEntry(state, runStart, end, pausedMs, now, newId);
  return {
    state: {
      ...state,
      phase: 'done',
      runEnd: end,
      paused: null,
      pausedTotal: pausedMs,
      doneAt: end,
      doneEntryId: entry === null ? null : entry.id,
    },
    effects: entry === null ? NO_EFFECTS : { addEntry: entry },
  };
}

/**
 * Builds a timer `focus` entry. Returns `null` when the session has no length (end ≤ start),
 * because an entry needs `end > start`. The entry never exceeds 12 h (spec §14.1).
 */
function makeEntry(
  state: AppState,
  start: number,
  rawEnd: number,
  rawPausedMs: number,
  now: number,
  newId: IdGenerator,
): Entry | null {
  const end = Math.min(rawEnd, start + MAX_ENTRY_MS);
  if (end <= start) return null;
  const pausedMs = Math.min(Math.max(0, rawPausedMs), end - start);
  const project = state.projects.find((p) => p.id === state.pid);
  return {
    id: newId(),
    kind: 'focus',
    start,
    end,
    pausedMs,
    projectId: state.pid,
    projectName: project?.name ?? '',
    projectColor: project?.color ?? '',
    intent: state.intent,
    source: 'timer',
    createdAt: now,
    updatedAt: now,
  };
}

/** Back to `idle` without a session; the intent stays in the field. */
function clearRun(state: AppState): AppState {
  return {
    ...state,
    phase: 'idle',
    runStart: null,
    runEnd: null,
    paused: null,
    pausedTotal: 0,
    doneAt: null,
  };
}

function unchanged(state: AppState): Transition {
  return { state, effects: NO_EFFECTS };
}
