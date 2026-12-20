import { useState, type ReactNode } from 'react';
import { reminderTooltip } from '../../domain/reminders';
import { ReminderPopover } from './ReminderPopover';

interface HeaderProps {
  /** Whether the bell is shown (`idle`, `run`, `break`; not in `done`, §5, §10). */
  showBell: boolean;
  remEvery: number;
  onReminderChange: (minutes: number) => void;
  onReminderPreview: () => void;
  /** Whether the cup button is shown (only in `idle`, §5). */
  showBreakButton: boolean;
  onBreakNow: () => void;
  /** Opens the calendar (§5, §15.1). */
  onOpenCalendar: () => void;
  /** Session dots in the middle column (§5, §13). */
  dots: ReactNode;
}

const SVG_PROPS = {
  viewBox: '0 0 24 24',
  'aria-hidden': true,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** Header (§5): the bell on the left (§10), session dots in the middle, the cup button „Zrób przerwę teraz” on the right. */
export function Header({
  showBell,
  remEvery,
  onReminderChange,
  onReminderPreview,
  showBreakButton,
  onBreakNow,
  onOpenCalendar,
  dots,
}: HeaderProps) {
  const [open, setOpen] = useState(false);
  // The popover is not available in `done`: close it when the bell goes away.
  if (!showBell && open) setOpen(false);
  const tooltip = reminderTooltip(remEvery);
  return (
    <header className="timer-header">
      <div className="reminder-wrap">
        {showBell ? (
          <>
            <button
              type="button"
              className={`icon-button${remEvery === 0 ? ' icon-button-dim' : ''}`}
              aria-label={tooltip}
              title={tooltip}
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
            >
              <svg {...SVG_PROPS}>
                <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5z" />
                <path d="M10 20.5a2 2 0 0 0 4 0" />
              </svg>
            </button>
            {open ? (
              <ReminderPopover
                remEvery={remEvery}
                onChange={onReminderChange}
                onPreview={onReminderPreview}
                onClose={() => setOpen(false)}
              />
            ) : null}
          </>
        ) : null}
      </div>
      {dots}
      <span className="timer-header-right">
        {showBreakButton ? (
          <button
            type="button"
            className="icon-button"
            aria-label="Zrób przerwę teraz"
            title="Zrób przerwę teraz"
            onClick={onBreakNow}
          >
            <svg {...SVG_PROPS}>
              <path d="M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9z" />
              <path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16" />
              <path d="M8 3.5v2M12 3.5v2" />
            </svg>
          </button>
        ) : null}
        <button
          type="button"
          className="icon-button"
          aria-label="Kalendarz"
          title="Kalendarz"
          onClick={onOpenCalendar}
        >
          <svg {...SVG_PROPS}>
            <rect x="4" y="5.5" width="16" height="14" rx="2.5" />
            <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
          </svg>
        </button>
      </span>
    </header>
  );
}
