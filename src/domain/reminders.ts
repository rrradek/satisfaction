import type { AppState } from './state';

/** Focus reminder intervals offered in the popover, minutes; 0 = off (spec §10). */
export const REMINDER_OPTIONS: readonly number[] = [0, 5, 10, 15, 20, 25];

/** No reminder rings when less than this much of the session is left (spec §10). */
export const REMINDER_END_GUARD_MS = 2 * 60 * 1000;

const MS_PER_MINUTE = 60 * 1000;

/** Label of one list option, e.g. „co 10 min”. */
export function reminderOptionLabel(minutes: number): string {
  return minutes === 0 ? 'Wyłączone' : `co ${minutes} min`;
}

/** Tooltip of the bell (spec §10). */
export function reminderTooltip(remEvery: number): string {
  return remEvery === 0 ? 'Przypomnienia wyłączone' : `Przypomnienie co ${remEvery} min`;
}

/**
 * Times (ms epoch) of the bowl sounds of the running session (spec §10).
 * A bowl rings at every multiple of the interval in worked time (pauses do not count, so a pause
 * shifts the times), unless fewer than 2 min of the session are left. While paused nothing is planned.
 * Bowls are scheduled ahead (§17.2), so a late bowl is not needed; `LATE_SOUND_MS` (2 s) is therefore
 * stricter than the 60 s window in §10 and avoids a bowl ringing long after its time.
 * Bowls that are already past are included; `audioPlan` drops them (a bowl that was due before a
 * pause always lies in the past after the shift, so it never rings twice).
 */
export function reminderTimes(state: AppState): number[] {
  return state.paused !== null ? [] : plannedReminderTimes(state);
}

/** Like `reminderTimes`, but also while paused (times as of the pause; a resume shifts them). */
export function plannedReminderTimes(state: AppState): number[] {
  if (state.phase !== 'run') return [];
  if (state.runStart === null || state.runEnd === null || state.remEvery <= 0) return [];
  const step = state.remEvery * MS_PER_MINUTE;
  const times: number[] = [];
  for (let k = 1; ; k += 1) {
    const at = state.runStart + state.pausedTotal + k * step;
    if (state.runEnd - at < REMINDER_END_GUARD_MS) break;
    times.push(at);
  }
  return times;
}
