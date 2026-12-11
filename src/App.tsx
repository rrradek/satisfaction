import { useEffect, useSyncExternalStore } from 'react';
import { formatCountdown } from './domain/format';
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

  // Window title (§3, §9): „mm:ss · projekt” during a session.
  const projectName = state.projects.find((p) => p.id === state.pid)?.name ?? '';
  const title =
    phase === 'run' ? `${formatCountdown(remainingMs(state, now))} · ${projectName}` : DEFAULT_TITLE;
  useEffect(() => {
    if (phase === 'idle' || phase === 'run') document.title = title;
  }, [phase, title]);

  return (
    <main className="app-column">
      {phase === 'idle' || phase === 'run' ? <TimerScreen snapshot={snapshot} store={store} /> : null}
    </main>
  );
}
