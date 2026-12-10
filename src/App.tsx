import { useEffect, useSyncExternalStore } from 'react';
import { store } from './store';

export default function App() {
  const { state } = useSyncExternalStore(store.subscribe, store.getSnapshot);

  useEffect(() => {
    store.start();
    return () => store.stop();
  }, []);

  useEffect(() => {
    if (state.phase === 'idle') document.title = 'Satisfaction';
  }, [state.phase]);

  return <main className="app-column" />;
}
