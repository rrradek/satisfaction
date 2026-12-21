import { LATE_SOUND_MS } from './audioPlan';
import { reminderTimes } from './reminders';
import type { AppState } from './state';

/**
 * The bowl time (ms epoch) whose edge flash should be showing at `now`, or `null` (spec §10).
 * The flash follows the bowl exactly: same times, same rules (only in `run`, not paused, never in
 * the last 2 minutes, pauses shift the times). Like a late sound (§17.2), a flash that is more than
 * `LATE_SOUND_MS` past is not shown, so returning to a hidden window never replays it.
 */
export function dueReminderFlash(state: AppState, now: number): number | null {
  let due: number | null = null;
  for (const at of reminderTimes(state)) {
    if (at <= now && now - at <= LATE_SOUND_MS) due = at;
  }
  return due;
}
