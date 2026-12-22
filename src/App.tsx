import { useEffect, useState, useSyncExternalStore } from 'react';
import { audio } from './audio/scheduler';
import { audioPlan } from './domain/audioPlan';
import { colorOn, formatCountdown } from './domain/format';
import { breakView, doneView } from './domain/phaseText';
import { createReminderMemory } from './domain/reminderMemory';
import { remainingMs } from './domain/timerMachine';
import { store } from './store';
import { CalendarScreen } from './ui/calendar/CalendarScreen';
import { VersionLabel } from './ui/VersionLabel';
import { ReminderFlash } from './ui/timer/ReminderFlash';
import { TimerScreen } from './ui/timer/TimerScreen';

const DEFAULT_TITLE = 'Satisfaction';

export default function App() {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const { state, now } = snapshot;
  const { phase } = state;
  const [screen, setScreen] = useState<'timer' | 'calendar'>('timer');

  useEffect(() => {
    store.start();
    return () => store.stop();
  }, []);

  // Keep the sounds scheduled in the AudioContext in step with the state (§17.2).
  // A bowl that already came due is not planned again: a pause right after it shifts its time
  // into the recent past, and the resume must not ring it twice (§10).
  useEffect(() => {
    const memory = createReminderMemory();
    const syncAudio = (): void => {
      const { state: current, now: at } = store.getSnapshot();
      const plan = audioPlan(current, at);
      const fresh = new Set(memory.unseen(current, plan.filter((p) => p.sound === 'bowl').map((p) => p.at)));
      audio.sync(plan.filter((p) => p.sound !== 'bowl' || fresh.has(p.at)));
      memory.markDue(current, at);
    };
    syncAudio();
    return store.subscribe(syncAudio);
  }, []);

  // Window title (§3, §9, §11, §12).
  const project = state.projects.find((p) => p.id === state.pid);
  const projectName = project?.name ?? '';
  let title = DEFAULT_TITLE;
  if (phase === 'run') title = `${formatCountdown(remainingMs(state, now))} · ${projectName}`;
  else if (phase === 'done') title = doneView(state, now).windowTitle;
  else if (phase === 'break') title = breakView(state, now).windowTitle;
  useEffect(() => {
    document.title = title;
  }, [title]);

  // Page background: project color in `done`, lighter grey in `break` (§4). The body animates it (0.6 s).
  const background = screen === 'calendar' ? '' : phase === 'done' ? (project?.color ?? '') : phase === 'break' ? 'var(--color-break-bg)' : '';
  useEffect(() => {
    document.body.style.backgroundColor = background;
    return () => {
      document.body.style.backgroundColor = '';
    };
  }, [background]);

  // The reminder glow sits above both screens, so switching screens neither repeats nor cuts it (§10).
  return (
    <>
      {screen === 'calendar' ? (
        <CalendarScreen snapshot={snapshot} store={store} onBack={() => setScreen('timer')} />
      ) : (
        <main className="app-column">
          <TimerScreen snapshot={snapshot} store={store} onUserGesture={audio.unlock}
            onPreviewBowl={() => audio.preview('bowl')}
            onOpenCalendar={() => setScreen('calendar')}
          />
        </main>
      )}
      <ReminderFlash state={state} now={now} color={project?.color ?? '#4f46e5'} />
      <VersionLabel color={screen === 'timer' && phase === 'done' && project ? colorOn(project.color) : undefined} />
    </>
  );
}
