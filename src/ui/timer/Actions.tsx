import type { Ref } from 'react';
import { colorOn } from '../../domain/format';
import type { Phase } from '../../domain/state';

interface ActionsProps {
  color: string;
  phase: Phase;
  paused: boolean;
  abortArmed: boolean;
  /** Ref for the main button, so Space can click it. */
  mainRef: Ref<HTMLButtonElement>;
  onMain: () => void;
  onEndEarly: () => void;
  onAbort: () => void;
  /** „+5 min skupienia” (`done`) and „+5 min przerwy” (`break`). */
  onPlusFive: () => void;
  /** „Pomiń przerwę” (`done`). */
  onSkipBreak: () => void;
}

function mainLabel(phase: Phase, paused: boolean): string {
  switch (phase) {
    case 'idle':
      return 'Rozpocznij sesję';
    case 'run':
      return paused ? 'Wznów' : 'Pauza';
    case 'done':
      return 'Przerwa 5 min';
    case 'break':
      return 'Zacznij nową sesję';
  }
}

/** Actions block 7 (§5): main button and secondary buttons for every phase (§7, §9, §11, §12). */
export function Actions({
  color,
  phase,
  paused,
  abortArmed,
  mainRef,
  onMain,
  onEndEarly,
  onAbort,
  onPlusFive,
  onSkipBreak,
}: ActionsProps) {
  const mainClass = `cta cta-${phase}`;
  const mainStyle =
    phase === 'idle' || phase === 'run'
      ? { background: color, color: colorOn(color) }
      : phase === 'done'
        ? { background: colorOn(color), color }
        : undefined;
  return (
    <div className="actions">
      <button ref={mainRef} type="button" className={mainClass} style={mainStyle} onClick={onMain}>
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
      {phase === 'done' ? (
        <>
          <button type="button" className="secondary" onClick={onPlusFive}>
            +5 min skupienia
          </button>
          <button type="button" className="secondary secondary-muted" onClick={onSkipBreak}>
            Pomiń przerwę
          </button>
        </>
      ) : null}
      {phase === 'break' ? (
        <button type="button" className="secondary" onClick={onPlusFive}>
          +5 min przerwy
        </button>
      ) : null}
    </div>
  );
}
