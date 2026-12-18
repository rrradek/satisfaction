import type { Ref } from 'react';

interface ActionsProps {
  color: string;
  phase: 'idle' | 'run';
  paused: boolean;
  abortArmed: boolean;
  /** Ref for the main button, so Space can click it. */
  mainRef: Ref<HTMLButtonElement>;
  onMain: () => void;
  onEndEarly: () => void;
  onAbort: () => void;
}

function mainLabel(phase: 'idle' | 'run', paused: boolean): string {
  if (phase === 'idle') return 'Rozpocznij sesję';
  return paused ? 'Wznów' : 'Pauza';
}

/** Actions block 7 (§5): main button and secondary buttons for `idle` and `run`. */
export function Actions({ color, phase, paused, abortArmed, mainRef, onMain, onEndEarly, onAbort }: ActionsProps) {
  return (
    <div className="actions">
      <button ref={mainRef} type="button" className="cta" style={{ background: color }} onClick={onMain}>
        {mainLabel(phase, paused)}
      </button>
      {phase === 'run' ? (
        <>
          <button type="button" className="secondary" onClick={onEndEarly}>
            Zakończ wcześniej i zapisz
          </button>
          <button type="button" className="secondary secondary-danger" onClick={onAbort}>
            {abortArmed ? 'Kliknij jeszcze raz, by przerwać' : 'Przerwij bez zapisu'}
          </button>
        </>
      ) : null}
    </div>
  );
}
