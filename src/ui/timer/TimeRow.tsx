interface TimeRowProps {
  /** Big time label, e.g. „45:00”. */
  time: string;
  /** Hide „−5” but keep its space, so the time stays centered (run phase, §9). */
  hideSub?: boolean;
  /** Hide „+5” too, keeping its space (`done` and `break`). */
  hideAdd?: boolean;
  onSubFive: () => void;
  onAddFive: () => void;
}

/** Row 5b (§5): „−5”, the big time, „+5”. */
export function TimeRow({ time, hideSub = false, hideAdd = false, onSubFive, onAddFive }: TimeRowProps) {
  return (
    <div className="time-row">
      <button
        type="button"
        className="step-button"
        aria-label="Odejmij 5 minut"
        style={hideSub ? { visibility: 'hidden' } : undefined}
        tabIndex={hideSub ? -1 : undefined}
        aria-hidden={hideSub ? true : undefined}
        onClick={onSubFive}
      >
        −5
      </button>
      <div className="time" aria-live="off">
        {time}
      </div>
      <button
        type="button"
        className="step-button"
        aria-label="Dodaj 5 minut"
        style={hideAdd ? { visibility: 'hidden' } : undefined}
        tabIndex={hideAdd ? -1 : undefined}
        aria-hidden={hideAdd ? true : undefined}
        onClick={onAddFive}
      >
        +5
      </button>
    </div>
  );
}
