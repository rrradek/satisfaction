import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { colorOn, formatClock, formatCountdown } from '../../domain/format';
import {
  END_TIME_ERROR_TOO_LONG,
  END_TIME_ERROR_TOO_SHORT,
  currentSeconds,
  parseEndTime,
} from '../../domain/idle';
import { BREAK_TITLE, DONE_TITLE, breakView, doneView } from '../../domain/phaseText';
import { isAbortArmed, projectedEnd, remainingMs } from '../../domain/timerMachine';
import { NOTICE_VISIBLE_MS, type Snapshot, type Store } from '../../store';
import { Actions } from './Actions';
import { Dial } from './Dial';
import { Dots } from './Dots';
import { Header } from './Header';
import { ProjectMenu } from './ProjectMenu';
import { ProjectPill } from './ProjectPill';
import { ReminderFlash } from './ReminderFlash';
import { RangeField, RunRange, StatusRange } from './RangeField';
import { TimeRow } from './TimeRow';
import { useTodayEntries } from './useTodayEntries';
import { asSpaceTarget, isSpaceBlocked } from './spaceKey';

const ERROR_VISIBLE_MS = NOTICE_VISIBLE_MS;
const INTENT_MAX_LENGTH = 80;
const MS_PER_SECOND = 1000;
const RUN_TITLE_FALLBACK = 'Skupienie';
/** Break dial colors (§6): within the plan and over it. */
const BREAK_DIAL_COLOR = '#ececee';
const BREAK_OVER_DIAL_COLOR = '#b4b4b9';
/** The end-of-session flash: 1.6 s, 3 times (§11). */
const FLASH_TOTAL_MS = 3 * 1600;

interface TimerScreenProps {
  snapshot: Snapshot;
  store: Pick<Store, 'dispatch' | 'subscribeHistory'>;
  /** Called from the start and break clicks, so audio may play later (§17.2). */
  onUserGesture?: () => void;
  /** „Odsłuchaj dźwięk misy” in the bell popover (§10). */
  onPreviewBowl?: () => void;
  /** Opens the calendar (§15.1). */
  onOpenCalendar?: () => void;
}

interface ErrorLine {
  text: string;
}

/** Timer screen for all four phases (§5, §7, §9, §11, §12). */
export function TimerScreen({ snapshot, store, onUserGesture, onPreviewBowl, onOpenCalendar }: TimerScreenProps) {
  const { state, now, notice } = snapshot;
  const { phase } = state;
  const running = phase === 'run';
  const done = phase === 'done';
  const [error, setError] = useState<ErrorLine | null>(null);
  const [abortArmedAt, setAbortArmedAt] = useState<number | null>(null);
  const mainRef = useRef<HTMLButtonElement>(null);
  const todayEntries = useTodayEntries(store, now);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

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
  let dialColor = project.color;
  let arcMinutes: number | undefined;
  let showHand = true;
  let dialLabel: string | undefined;
  let statusText: string | null = null;
  const onColor = colorOn(project.color);
  if (done) {
    const view = doneView(state, now);
    time = view.time;
    dialMinutes = 60;
    arcMinutes = 60 + view.overMinutes;
    showHand = false;
    dialColor = onColor;
    dialLabel = 'Sesja zakończona';
    statusText = view.range;
  } else if (phase === 'break') {
    const view = breakView(state, now);
    time = view.time;
    const over = view.overMinutes > 0;
    dialMinutes = over ? view.overMinutes : view.remainingMinutes;
    dialColor = over ? BREAK_OVER_DIAL_COLOR : BREAK_DIAL_COLOR;
    dialLabel = 'Czas przerwy';
    statusText = view.range;
  } else if (running) {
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
    onUserGesture?.();
    if (done) store.dispatch({ type: 'startBreak' });
    else if (phase === 'break') store.dispatch({ type: 'endBreak' });
    else if (!running) store.dispatch({ type: 'start' });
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

  let title = 'Jaki jest twój cel?';
  if (running) title = state.intent === '' ? RUN_TITLE_FALLBACK : state.intent;
  else if (done) title = DONE_TITLE;
  else if (phase === 'break') title = BREAK_TITLE;

  const doneVars: CSSProperties | undefined = done
    ? ({
        '--color-text': onColor,
        '--color-text-secondary': onColor,
        '--color-dial-ticks': onColor,
        '--color-on': onColor,
        // Panels move away from the text color, so they never lower its contrast.
        '--color-done-panel': onColor === '#ffffff' ? 'rgba(0, 0, 0, 0.14)' : 'rgba(255, 255, 255, 0.14)',
      } as CSSProperties)
    : undefined;
  const flashing = done && state.doneAt !== null && now - state.doneAt < FLASH_TOTAL_MS;

  return (
    <div className={`timer timer-${phase}`} style={doneVars}>
      {flashing ? <div className="flash" aria-hidden="true" /> : null}
      <ReminderFlash state={state} now={now} color={project.color} />
      <Header
        showBell={!done}
        remEvery={state.remEvery}
        onReminderChange={(minutes) => store.dispatch({ type: 'patch', patch: { remEvery: minutes } })}
        onReminderPreview={() => onPreviewBowl?.()}
        showBreakButton={phase === 'idle'}
        onBreakNow={() => {
          onUserGesture?.();
          store.dispatch({ type: 'startBreak' });
        }}
        onOpenCalendar={() => onOpenCalendar?.()}
        dots={<Dots entries={todayEntries} projects={state.projects} now={now} done={done} onColor={onColor} />}
      />
      <h1 className="timer-title">{title}</h1>
      {phase !== 'break' ? (
        <div className="project-wrap">
          <ProjectPill
            project={project}
            active={phase === 'idle'}
            open={menuOpen}
            onToggle={() => setMenuOpen((open) => !open)}
          />
          {menuOpen && phase === 'idle' ? (
            <ProjectMenu
              projects={state.projects}
              selectedId={project.id}
              store={store}
              newId={() => crypto.randomUUID()}
              onClose={closeMenu}
            />
          ) : null}
        </div>
      ) : null}
      {phase === 'idle' ? (
        <input
          className="intent"
          aria-label="Intencja"
          placeholder="Intencja"
          maxLength={INTENT_MAX_LENGTH}
          value={state.intent}
          onChange={(event) => store.dispatch({ type: 'patch', patch: { intent: event.target.value } })}
        />
      ) : null}
      <section className="card">
        <div className="dial-box">
          <Dial
            minutes={dialMinutes}
            color={dialColor}
            {...(arcMinutes === undefined ? {} : { arcMinutes })}
            {...(dialLabel === undefined ? {} : { label: dialLabel })}
            hand={showHand}
            readOnly={phase !== 'idle'}
            onDrag={(angle) => store.dispatch({ type: 'dragDial', angle })}
            onStep={(delta) => store.dispatch({ type: 'stepDial', delta })}
          />
        </div>
        <TimeRow
          time={time}
          hideSub={phase !== 'idle'}
          hideAdd={done || phase === 'break'}
          onSubFive={() => store.dispatch({ type: 'subFive' })}
          onAddFive={() => store.dispatch({ type: running ? 'plusFive' : 'addFive' })}
        />
        {statusText !== null ? (
          <StatusRange text={statusText} />
        ) : running && state.runStart !== null && runEnd !== null ? (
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
        phase={phase}
        paused={paused}
        abortArmed={abortArmed}
        mainRef={mainRef}
        onMain={onMain}
        onEndEarly={() => {
          setAbortArmedAt(null);
          store.dispatch({ type: 'endEarly' });
        }}
        onAbort={onAbort}
        onPlusFive={() => store.dispatch({ type: done ? 'plusFiveFocus' : 'plusFiveBreak' })}
        onSkipBreak={() => store.dispatch({ type: 'skipBreak' })}
      />
    </div>
  );
}
