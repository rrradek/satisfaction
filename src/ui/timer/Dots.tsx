import { useState } from 'react';
import { aggregate, localDayRange, resolveEntryDisplay, todayDots, type ProjectRef } from '../../domain/aggregate';
import type { Entry } from '../../domain/entry';
import { formatWorkDuration, pluralSession } from '../../domain/format';

interface DotsProps {
  entries: readonly Entry[];
  projects: readonly ProjectRef[];
  now: number;
  /** Lit dots use the on-color in `done` (§13). */
  done: boolean;
  onColor: string;
}

const EMPTY_DOT = '#5a5a5f';

/** Session dots of today (§13); a click shows or hides the „Dziś: …” line. */
export function Dots({ entries, projects, now, done, onColor }: DotsProps) {
  const [open, setOpen] = useState(false);
  const { sessions, total } = todayDots(entries, now);
  const { from, to } = localDayRange(now);
  const totals = aggregate(sessions, from, to, projects);
  const line = `Dziś: ${totals.sessions} ${pluralSession(totals.sessions)} · ${formatWorkDuration(totals.focusSeconds)}`;

  return (
    <div className="dots-wrap">
      <button
        type="button"
        className="dots"
        aria-expanded={open}
        aria-label="Sesje dzisiaj"
        onClick={() => setOpen((value) => !value)}
      >
        {Array.from({ length: total }, (_, index) => {
          const session = sessions[index];
          const style = session
            ? { backgroundColor: done ? onColor : resolveEntryDisplay(session, projects).color }
            : done
              ? { backgroundColor: onColor, opacity: 0.3 }
              : { backgroundColor: EMPTY_DOT };
          return <span key={index} className="dot" style={style} />;
        })}
      </button>
      {open ? <p className="dots-line">{line}</p> : null}
    </div>
  );
}
