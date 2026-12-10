import { reduce, type Action, type AppState } from './domain/state';
import { loadState, saveState } from './storage/appState';

export interface Snapshot {
  state: AppState;
  /** Last tick time, ms epoch. */
  now: number;
}

export interface Store {
  subscribe(listener: () => void): () => void;
  getSnapshot(): Snapshot;
  dispatch(action: Action): void;
  start(): void;
  stop(): void;
}

export const TICK_MS = 250;

export function createStore(
  initial: AppState,
  clock: () => number,
  persist: (state: AppState) => void,
): Store {
  let snapshot: Snapshot = { state: initial, now: clock() };
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | undefined;

  const emit = (): void => listeners.forEach((l) => l());

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    dispatch(action) {
      const now = clock();
      const state = reduce(snapshot.state, action, now);
      snapshot = { state, now };
      persist(state);
      emit();
    },
    start() {
      if (timer !== undefined) return;
      timer = setInterval(() => {
        snapshot = { state: snapshot.state, now: clock() };
        emit();
      }, TICK_MS);
    },
    stop() {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
    },
  };
}

/** App-wide store backed by localStorage. `Date.now()` is fine here, outside the domain. */
export const store: Store = createStore(
  loadState(),
  () => Date.now(),
  (s) => {
    saveState(s);
  },
);
