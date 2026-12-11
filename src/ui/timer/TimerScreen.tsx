import { useEffect, useState } from 'react';
import { formatClock, formatCountdown } from '../../domain/format';
import {
  END_TIME_ERROR_TOO_LONG,
  END_TIME_ERROR_TOO_SHORT,
  currentSeconds,
  parseEndTime,
} from '../../domain/idle';
import type { Snapshot, Store } from '../../store';
import { Dial } from './Dial';
import { RangeField } from './RangeField';
import { TimeRow } from './TimeRow';

const ERROR_VISIBLE_MS = 3500;
const INTENT_MAX_LENGTH = 80;
const MS_PER_SECOND = 1000;

interface TimerScreenProps {
  snapshot: Snapshot;
  store: Pick<Store, 'dispatch'>;
}

interface ErrorLine {
  text: string;
}

/** Timer screen, idle phase for now (§5, §7). Starting a session comes later (T6/T7). */
export function TimerScreen({ snapshot, store }: TimerScreenProps) {
  const { state, now } = snapshot;
  const [error, setError] = useState<ErrorLine | null>(null);

  const lockExpired = state.endLock !== null && state.endLock - now < 60 * MS_PER_SECOND;
  useEffect(() => {
    if (lockExpired) store.dispatch({ type: 'releaseEndLock' });
  }, [lockExpired, store]);

  useEffect(() => {
    if (!error) return undefined;
    const timer = setTimeout(() => setError(null), ERROR_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [error]);

  const project = state.projects.find((p) => p.id === state.pid) ?? state.projects[0];
  const seconds = currentSeconds(state, now);
  const locked = state.endLock !== null;
  const time = locked ? formatCountdown((state.endLock ?? now) - now) : formatClock(seconds);
  const end = state.endLock ?? now + state.dur * MS_PER_SECOND;

  const commitEnd = (text: string): void => {
    const result = parseEndTime(text, now);
    if (result.ok) {
      store.dispatch({ type: 'setEndLock', endLock: result.endLock });
    } else if (result.reason === 'tooLong') {
      setError({ text: END_TIME_ERROR_TOO_LONG });
    } else if (result.reason === 'tooShort') {
      setError({ text: END_TIME_ERROR_TOO_SHORT });
    }
  };

  return (
    <div className="timer">
      <h1 className="timer-title">Jaki jest twój cel?</h1>
      <input
        className="intent"
        aria-label="Intencja"
        placeholder="Intencja"
        maxLength={INTENT_MAX_LENGTH}
        value={state.intent}
        onChange={(event) => store.dispatch({ type: 'patch', patch: { intent: event.target.value } })}
      />
      <section className="card">
        <div className="dial-box">
          <Dial
            minutes={seconds / 60}
            color={project.color}
            onDrag={(angle) => store.dispatch({ type: 'dragDial', angle })}
            onStep={(delta) => store.dispatch({ type: 'stepDial', delta })}
          />
        </div>
        <TimeRow
          time={time}
          onSubFive={() => store.dispatch({ type: 'subFive' })}
          onAddFive={() => store.dispatch({ type: 'addFive' })}
        />
        <RangeField now={now} end={end} onCommit={commitEnd} />
      </section>
      {error ? (
        <p className="error-line" role="alert">
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5v5.5" />
            <circle cx="12" cy="16.5" r="1" fill="currentColor" stroke="none" />
          </svg>
          <span>{error.text}</span>
        </p>
      ) : null}
      <div className="actions">
        <button type="button" className="cta" style={{ background: project.color }}>
          Rozpocznij sesję
        </button>
      </div>
    </div>
  );
}
