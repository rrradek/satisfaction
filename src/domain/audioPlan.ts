import type { AppState } from './state';
import { reminderTimes } from './reminders';
import { breakEnd } from './timerMachine';

/** `bowl`: focus reminder (§10). `chime`: end of session or break (§11, §12). */
export type Sound = 'bowl' | 'chime';

export interface PlannedSound {
  sound: Sound;
  /** When the sound starts, ms epoch. */
  at: number;
}

/**
 * A sound that was due up to this long ago still plays (late by at most this much, §22 no. 10).
 * Older ones are dropped, so reopening the app never plays a backlog of sounds (§10, §17.2).
 */
export const LATE_SOUND_MS = 2000;

/**
 * Sounds to schedule ahead in the `AudioContext` (spec §17.2): the session end chime and the
 * break end chime. A pause, an abort or leaving the phase removes the chime from the plan.
 * In `done` the chime stays at `doneAt`, so an early end rings right away and a normal end keeps
 * the chime already scheduled at `runEnd`.
 */
export function audioPlan(state: AppState, now: number): PlannedSound[] {
  const plan: PlannedSound[] = reminderTimes(state).map((at) => ({ sound: 'bowl', at }));
  const chimeAt = chimeTime(state);
  if (chimeAt !== null) plan.push({ sound: 'chime', at: chimeAt });
  return plan.filter((item) => item.at >= now - LATE_SOUND_MS);
}

function chimeTime(state: AppState): number | null {
  switch (state.phase) {
    case 'run':
      return state.paused === null ? state.runEnd : null;
    case 'done':
      return state.doneAt;
    case 'break':
      return state.brkRang ? null : breakEnd(state);
    case 'idle':
      return null;
  }
}
