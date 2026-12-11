import { useEffect, useSyncExternalStore } from 'react';
import { store } from './store';
import { TimerScreen } from './ui/timer/TimerScreen';

export default function App() {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const { phase } = snapshot.state;

  useEffect(() => {
    store.start();
    return () => store.stop();
  }, []);

  useEffect(() => {
    if (phase === 'idle') document.title = 'Satisfaction';
  }, [phase]);

  return (
    <main className="app-column">
      {phase === 'idle' ? <TimerScreen snapshot={snapshot} store={store} /> : null}
    </main>
  );
}
