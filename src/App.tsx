import { useEffect, useSyncExternalStore } from 'react';
import { formatCountdown } from './domain/format';
import { breakView, doneView } from './domain/phaseText';
import { remainingMs } from './domain/timerMachine';
import { store } from './store';
import { TimerScreen } from './ui/timer/TimerScreen';

const DEFAULT_TITLE = 'Satisfaction';

export default function App() {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const { state, now } = snapshot;
  const { phase } = state;

  useEffect(() => {
    store.start();
    return () => store.stop();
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
  const background = phase === 'done' ? (project?.color ?? '') : phase === 'break' ? 'var(--color-break-bg)' : '';
  useEffect(() => {
    document.body.style.backgroundColor = background;
    return () => {
      document.body.style.backgroundColor = '';
    };
  }, [background]);

  return (
    <main className="app-column">
      <TimerScreen snapshot={snapshot} store={store} />
    </main>
  );
}
