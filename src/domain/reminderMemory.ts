import { plannedReminderTimes } from './reminders';
import type { AppState } from './state';

/**
 * Identity of a reminder that survives pauses (spec §10): the session start plus the worked time
 * at which the bowl rings. A pause shifts the bowl's wall-clock time but not this key.
 */
export function reminderKey(state: AppState, at: number): string {
  const start = state.runStart ?? 0;
  return `${start}:${at - start - state.pausedTotal}`;
}

/**
 * Remembers which reminders already came due, so a pause right after a bowl and a later resume
 * (which shifts the bowl's time into the recent past) never repeat the bowl or its flash.
 */
export interface ReminderMemory {
  /** Drops the reminders that already came due. */
  unseen(state: AppState, times: readonly number[]): number[];
  /** Remembers the reminders of `state` that are due at `now`. */
  markDue(state: AppState, now: number): void;
}

export function createReminderMemory(): ReminderMemory {
  const seen = new Set<string>();
  return {
    unseen: (state, times) => times.filter((at) => !seen.has(reminderKey(state, at))),
    markDue(state, now) {
      // While paused, only reminders due up to the moment of the pause count as used.
      const limit = state.paused !== null ? Math.min(now, state.paused) : now;
      for (const at of plannedReminderTimes(state)) {
        if (at <= limit) seen.add(reminderKey(state, at));
      }
    },
  };
}
