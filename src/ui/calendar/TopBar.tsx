import { rangeLabel } from '../../domain/calendarRange';
import type { CalView } from '../../domain/state';

export interface LiveIndicator {
  color: string;
  time: string;
}

interface TopBarProps {
  view: CalView;
  anchor: Date;
  /** Running session or break shown next to „← Timer”: dot color and `mm:ss`. */
  live: LiveIndicator | null;
  onBack: () => void;
  onViewChange: (view: CalView) => void;
  onPrev: () => void;
  onToday: () => void;
  onNext: () => void;
  onAdd: () => void;
}

const VIEWS: readonly { id: CalView; label: string }[] = [
  { id: 'day', label: 'Dzień' },
  { id: 'week', label: 'Tydzień' },
  { id: 'month', label: 'Miesiąc' },
];

/** Top bar of the calendar screen (§15.1). */
export function TopBar({ view, anchor, live, onBack, onViewChange, onPrev, onToday, onNext, onAdd }: TopBarProps) {
  return (
    <header className="cal-topbar">
      <div className="cal-topbar-left">
        <button type="button" className="cal-button" onClick={onBack}>
          ← Timer
        </button>
        {live !== null ? (
          <span className="cal-live">
            <span className="cal-live-dot" style={{ backgroundColor: live.color }} aria-hidden="true" />
            <span className="cal-live-time">{live.time}</span>
          </span>
        ) : null}
      </div>
      <div className="cal-segmented" role="group" aria-label="Widok">
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`cal-segment${item.id === view ? ' cal-segment-active' : ''}`}
            aria-pressed={item.id === view}
            onClick={() => onViewChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="cal-nav">
        <button type="button" className="cal-button" aria-label="Poprzedni okres" onClick={onPrev}>
          ‹
        </button>
        <button type="button" className="cal-button" onClick={onToday}>
          Dziś
        </button>
        <button type="button" className="cal-button" aria-label="Następny okres" onClick={onNext}>
          ›
        </button>
      </div>
      <h1 className="cal-range">{rangeLabel(view, anchor)}</h1>
      <button type="button" className="cal-button cal-add" aria-label="Dodaj wpis" title="Dodaj wpis" onClick={onAdd}>
        +
      </button>
    </header>
  );
}
