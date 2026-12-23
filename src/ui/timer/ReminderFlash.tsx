import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { dueReminderFlash } from '../../domain/reminderFlash';
import { createReminderMemory, reminderKey } from '../../domain/reminderMemory';
import type { AppState } from '../../domain/state';

interface ReminderFlashProps {
  state: AppState;
  now: number;
  /** Color of the session's project. */
  color: string;
}

/** Whether the window can be seen; a flash never starts in a hidden window (spec §10). */
function pageVisible(): boolean {
  return document.visibilityState !== 'hidden' && !document.hidden;
}

/**
 * Soft glow that pulses twice in the project color with each focus reminder bowl (spec §10).
 * Rendered once in `App`, above both screens, so switching screens neither repeats nor cuts it.
 * The pure decision lives in `dueReminderFlash`; this keeps a started flash for its whole
 * animation, removes it at once when the run is paused or left, and remembers which reminders
 * were already handled.
 */
export function ReminderFlash({ state, now, color }: ReminderFlashProps) {
  const memory = useRef(createReminderMemory());
  const [active, setActive] = useState<string | null>(null);
  const running = state.phase === 'run' && state.paused === null;

  // Leaving the run (pause, end, abort) removes the glow at once and forgets it.
  if (!running && active !== null) setActive(null);

  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  // Reminders that came due while the window was hidden are used up: no flash on return (§10).
  useEffect(() => {
    const onVisible = (): void => {
      if (pageVisible()) memory.current.markDue(latest.current, Date.now());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  useEffect(() => {
    if (!running) {
      memory.current.markDue(state, now); // a pause uses up the reminders due before it
      return;
    }
    if (pageVisible()) {
      const due = dueReminderFlash(state, now, (times) => memory.current.unseen(state, times));
      if (due !== null) setActive(reminderKey(state, due));
    }
    memory.current.markDue(state, now);
  }, [state, now, running]);

  if (!running || active === null) return null;
  return (
    <div
      key={active}
      className="reminder-flash"
      style={{ '--reminder-flash-color': color } as CSSProperties}
      aria-hidden="true"
      onAnimationEnd={() => setActive(null)}
    />
  );
}
