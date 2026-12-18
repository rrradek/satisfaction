// Texts and numbers shown in the `done` and `break` phases (spec §11, §12).
// Pure functions of the state and `now`; no React, no DOM, no clock reads.

import { formatClock, formatTimeOfDay } from './format';
import type { AppState } from './state';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
/** After this long the `done` range field switches from the end time to the overtime text (§11). */
const DONE_END_HINT_MS = 60 * MS_PER_SECOND;

export const DONE_TITLE = 'Sesja zakończona';
export const DONE_WINDOW_TITLE = '✓ Sesja zakończona';
export const BREAK_TITLE = 'Przerwa';

/** Everything the screen shows for `done` or `break`. */
export interface PhaseView {
  /** Big time label. */
  time: string;
  /** Text of the range field (5c). */
  range: string;
  /** Window title (`document.title`). */
  windowTitle: string;
  /** Minutes over the plan (0 before the plan has run out). */
  overMinutes: number;
  /** Minutes left in a break, 0 once the plan is over. */
  remainingMinutes: number;
}

function wholeSeconds(ms: number): number {
  return Math.max(0, Math.floor(ms / MS_PER_SECOND));
}

function planMinutes(seconds: number): number {
  return Math.round(seconds / SECONDS_PER_MINUTE);
}

/** `done` (§11): the clock keeps running up from the session length. */
export function doneView(state: AppState, now: number): PhaseView {
  const doneAt = state.doneAt ?? now;
  const overMs = Math.max(0, now - doneAt);
  const overSeconds = wholeSeconds(overMs);
  const showOver = overMs >= DONE_END_HINT_MS;
  const over = `+${formatClock(overSeconds)} ponad plan`;
  return {
    time: formatClock(state.planned + overSeconds),
    range: showOver
      ? `Plan ${planMinutes(state.planned)} min · ${over}`
      : `Koniec o ${formatTimeOfDay(doneAt)}`,
    windowTitle: showOver ? `✓ ${over}` : DONE_WINDOW_TITLE,
    overMinutes: overSeconds / SECONDS_PER_MINUTE,
    remainingMinutes: 0,
  };
}

/** `break` (§12): counts down to the plan, then counts the whole break up. */
export function breakView(state: AppState, now: number): PhaseView {
  const start = state.brkStart ?? now;
  const planMs = state.brkLen * MS_PER_SECOND;
  const elapsedMs = Math.max(0, now - start);
  if (elapsedMs < planMs) {
    const leftSeconds = Math.ceil((planMs - elapsedMs) / MS_PER_SECOND);
    return {
      time: formatClock(leftSeconds),
      range: `Przerwa do ${formatTimeOfDay(start + planMs)}`,
      windowTitle: `Przerwa ${formatClock(leftSeconds)}`,
      overMinutes: 0,
      remainingMinutes: leftSeconds / SECONDS_PER_MINUTE,
    };
  }
  const overSeconds = wholeSeconds(elapsedMs - planMs);
  const over = `+${formatClock(overSeconds)}`;
  return {
    time: formatClock(wholeSeconds(elapsedMs)),
    range: `Plan ${planMinutes(state.brkLen)} min · ponad plan ${over}`,
    windowTitle: `Przerwa ${over}`,
    overMinutes: overSeconds / SECONDS_PER_MINUTE,
    remainingMinutes: 0,
  };
}
