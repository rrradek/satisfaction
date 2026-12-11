import { useEffect, useRef, useState } from 'react';
import { formatClock, formatCountdown } from '../../domain/format';
import {
  END_TIME_ERROR_TOO_LONG,
  END_TIME_ERROR_TOO_SHORT,
  currentSeconds,
  parseEndTime,
} from '../../domain/idle';
import { isAbortArmed, projectedEnd, remainingMs } from '../../domain/timerMachine';
import { NOTICE_VISIBLE_MS, type Snapshot, type Store } from '../../store';
import { Actions } from './Actions';
import { Dial } from './Dial';
import { RangeField, RunRange } from './RangeField';
import { TimeRow } from './TimeRow';
import { asSpaceTarget, isSpaceBlocked } from './spaceKey';

const ERROR_VISIBLE_MS = NOTICE_VISIBLE_MS;
const INTENT_MAX_LENGTH = 80;
const MS_PER_SECOND = 1000;
const RUN_TITLE_FALLBACK = 'Skupienie';

interface TimerScreenProps {
  snapshot: Snapshot;
  store: Pick<Store, 'dispatch'>;
}

interface ErrorLine {
  text: string;
}

/** Timer screen for the `idle` and `run` phases (§5, §7, §9). */
export function TimerScreen({ snapshot, store }: TimerScreenProps) {
  const { state, now, notice } = snapshot;
  const running = state.phase === 'run';
  const [error, setError] = useState<ErrorLine | null>(null);
  const [abortArmedAt, setAbortArmedAt] = useState<number | null>(null);
  const mainRef = useRef<HTMLButtonElement>(null);

  const lockExpired = state.endLock !== null && state.endLock - now < 60 * MS_PER_SECOND;
  useEffect(() => {
    if (lockExpired && !running) store.dispatch({ type: 'releaseEndLock' });
  }, [lockExpired, running, store]);

  useEffect(() => {
    if (!error) return undefined;
    const timer = setTimeout(() => setError(null), ERROR_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [error]);

  // Space clicks the main button unless focus is in a field, button, dial or form (§7).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== ' ' || event.repeat || event.defaultPrevented) return;
      if (isSpaceBlocked(asSpaceTarget(event.target))) return;
      event.preventDefault();
      mainRef.current?.click();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const project = state.projects.find((p) => p.id === state.pid) ?? state.projects[0];
  const paused = state.paused !== null;
  const abortArmed = isAbortArmed(abortArmedAt, now);

  let time: string;
  let dialMinutes: number;
  if (running) {
    const left = remainingMs(state, now);
    time = formatCountdown(left);
    dialMinutes = left / MS_PER_SECOND / 60;
  } else {
    const seconds = currentSeconds(state, now);
    const locked = state.endLock !== null;
    time = locked ? formatCountdown((state.endLock ?? now) - now) : formatClock(seconds);
    dialMinutes = seconds / 60;
  }
  const idleEnd = state.endLock ?? now + state.dur * MS_PER_SECOND;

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

  const onMain = (): void => {
    setAbortArmedAt(null);
    if (!running) store.dispatch({ type: 'start' });
    else store.dispatch({ type: paused ? 'resume' : 'pause' });
  };

  const onAbort = (): void => {
    if (abortArmed) {
      setAbortArmedAt(null);
      store.dispatch({ type: 'abort' });
    } else {
      setAbortArmedAt(now);
    }
  };

  const noticeText = notice !== null && now - notice.at < NOTICE_VISIBLE_MS ? notice.text : null;
  const errorText = error?.text ?? noticeText;
  const runEnd = projectedEnd(state, now);

  return (
    <div className="timer">
      <h1 className="timer-title">
        {running ? (state.intent === '' ? RUN_TITLE_FALLBACK : state.intent) : 'Jaki jest twój cel?'}
      </h1>
      {running ? null : (
        <input
          className="intent"
          aria-label="Intencja"
          placeholder="Intencja"
          maxLength={INTENT_MAX_LENGTH}
          value={state.intent}
          onChange={(event) => store.dispatch({ type: 'patch', patch: { intent: event.target.value } })}
        />
      )}
      <section className="card">
        <div className="dial-box">
          <Dial
            minutes={dialMinutes}
            color={project.color}
            readOnly={running}
            onDrag={(angle) => store.dispatch({ type: 'dragDial', angle })}
            onStep={(delta) => store.dispatch({ type: 'stepDial', delta })}
          />
        </div>
        <TimeRow
          time={time}
          hideSub={running}
          onSubFive={() => store.dispatch({ type: 'subFive' })}
          onAddFive={() => store.dispatch({ type: running ? 'plusFive' : 'addFive' })}
        />
        {running && state.runStart !== null && runEnd !== null ? (
          <RunRange start={state.runStart} end={runEnd} paused={paused} />
        ) : (
          <RangeField now={now} end={idleEnd} onCommit={commitEnd} />
        )}
      </section>
      {errorText ? (
        <p className="error-line" role="alert">
          <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5v5.5" />
            <circle cx="12" cy="16.5" r="1" fill="currentColor" stroke="none" />
          </svg>
          <span>{errorText}</span>
        </p>
      ) : null}
      <Actions
        color={project.color}
        phase={running ? 'run' : 'idle'}
        paused={paused}
        abortArmed={abortArmed}
        mainRef={mainRef}
        onMain={onMain}
        onEndEarly={() => {
          setAbortArmedAt(null);
          store.dispatch({ type: 'endEarly' });
        }}
        onAbort={onAbort}
      />
    </div>
  );
}
