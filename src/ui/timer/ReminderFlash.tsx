import { useState, type CSSProperties } from 'react';
import { dueReminderFlash } from '../../domain/reminderFlash';
import type { AppState } from '../../domain/state';

interface ReminderFlashProps {
  state: AppState;
  now: number;
  /** Color of the session's project. */
  color: string;
}

/**
 * Edge frame that flashes twice in the project color with each focus reminder bowl (spec §10).
 * The pure decision lives in `dueReminderFlash`; this only restarts the CSS animation (new `key`)
 * the first time a flash time is due.
 */
export function ReminderFlash({ state, now, color }: ReminderFlashProps) {
  const due = dueReminderFlash(state, now);
  const [shown, setShown] = useState<number | null>(null);
  if (due !== null && due !== shown) setShown(due);
  if (shown === null) return null;
  return (
    <div
      key={shown}
      className="reminder-flash"
      style={{ '--reminder-flash-color': color } as CSSProperties}
      aria-hidden="true"
    />
  );
}
