import { useRef, useState, type KeyboardEvent } from 'react';
import { formatTimeOfDay } from '../../domain/format';

interface RangeFieldProps {
  now: number;
  /** End timestamp (ms epoch) shown as the raised button. */
  end: number;
  /** Called with the typed `HH:MM`; the parent validates it. */
  onCommit: (text: string) => void;
}

export function ArrowRight() {
  return (
    <svg className="range-arrow" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h15M14 6.5l5.5 5.5-5.5 5.5" />
    </svg>
  );
}

interface RunRangeProps {
  start: number;
  end: number;
  paused: boolean;
}

/** Range field 5c with a status text (`done`, `break`; §11, §12). */
export function StatusRange({ text }: { text: string }) {
  return (
    <div className="range">
      <span>{text}</span>
    </div>
  );
}

/** Range field 5c in `run` (§9): „start → koniec”, or „Pauza · start → przewidywany koniec”. */
export function RunRange({ start, end, paused }: RunRangeProps) {
  return (
    <div className="range">
      {paused ? <span className="range-muted">Pauza ·</span> : null}
      <span className="range-muted">{formatTimeOfDay(start)}</span>
      <ArrowRight />
      <span>{formatTimeOfDay(end)}</span>
    </div>
  );
}

/** Range field 5c (§5, §7): „teraz → koniec”, the end time is editable as HH:MM. */
export function RangeField({ now, end, onCommit }: RangeFieldProps) {
  const [editing, setEditing] = useState(false);
  const finished = useRef(false);

  const startEditing = (): void => {
    finished.current = false;
    setEditing(true);
  };

  const finish = (text: string | null): void => {
    if (finished.current) return;
    finished.current = true;
    setEditing(false);
    if (text) onCommit(text);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault();
      finish(event.currentTarget.value);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      finish(null);
    }
  };

  return (
    <div className="range">
      <span className="range-muted">{formatTimeOfDay(now)}</span>
      <ArrowRight />
      {editing ? (
        <input
          className="end-input"
          type="time"
          aria-label="Godzina końca sesji"
          defaultValue={formatTimeOfDay(end)}
          autoFocus
          onKeyDown={onKeyDown}
          onBlur={(event) => finish(event.currentTarget.value)}
        />
      ) : (
        <button
          type="button"
          className="end-button"
          title="Kliknij i wpisz, do której godziny masz czas"
          onClick={startEditing}
        >
          {formatTimeOfDay(end)}
        </button>
      )}
    </div>
  );
}
