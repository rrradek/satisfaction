import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultState, type AppState } from './domain/state';
import { createEffectRunner, SAVE_ERROR_TEXT, AUTO_SAVE_TEXT, type EffectRunner } from './effects';
import { openEntriesDb } from './storage/entriesDb';
import { createStore } from './store';

const MINUTE = 60_000;
const T0 = 1_700_000_000_000;

function oneMinuteState(): AppState {
  return { ...createDefaultState(), dur: 60, planned: 60 };
}

let counter = 0;
const newId = (): string => `id-${(counter += 1)}`;

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 20));
}

describe('store run phase', () => {
  it('a 1 min session ends and creates exactly one focus entry', async () => {
    const db = await openEntriesDb('store-run-1');
    let t = T0;
    const persist = vi.fn();
    const store = createStore(oneMinuteState(), () => t, persist, {
      runEffects: createEffectRunner(() => Promise.resolve(db)),
      newId,
    });
    store.dispatch({ type: 'start' });
    t = T0 + MINUTE;
    store.dispatch({ type: 'tick' });
    store.dispatch({ type: 'tick' });
    await flush();
    const entries = await db.getAll();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: 'focus', start: T0, end: T0 + MINUTE, source: 'timer' });
    expect(store.getSnapshot().state.phase).toBe('done');
    db.close();
  });

  it('reload after the end time gives exactly one entry', async () => {
    const db = await openEntriesDb('store-run-2');
    const runEffects = createEffectRunner(() => Promise.resolve(db));
    let t = T0;
    let saved: AppState = oneMinuteState();
    const first = createStore(saved, () => t, (s) => (saved = s), { runEffects, newId });
    first.dispatch({ type: 'start' });
    const midSession = saved;
    t = T0 + 5 * MINUTE;
    // Reopen twice from the state saved mid-session, as if the first write never persisted state.
    for (let i = 0; i < 2; i += 1) {
      const reopened = createStore(midSession, () => t, vi.fn(), { runEffects, newId });
      reopened.start();
      reopened.stop();
      await flush();
    }
    const entries = await db.getAll();
    expect(entries).toHaveLength(1);
    expect(entries[0].end).toBe(T0 + MINUTE);
    db.close();
  });

  it('saves the entry before the state', async () => {
    const order: string[] = [];
    let t = T0;
    const store = createStore(
      oneMinuteState(),
      () => t,
      (s) => order.push(`state:${s.phase}`),
      {
        runEffects: () => {
          order.push('entry');
          return Promise.resolve({});
        },
        newId,
      },
    );
    store.dispatch({ type: 'start' });
    t = T0 + MINUTE;
    store.dispatch({ type: 'tick' });
    await flush();
    expect(order).toEqual(['state:run', 'entry', 'state:done']);
  });

  it('shows an error when the write fails and still changes phase', async () => {
    let t = T0;
    const persist = vi.fn();
    const store = createStore(oneMinuteState(), () => t, persist, {
      runEffects: () => Promise.reject(new Error('quota')),
      newId,
    });
    store.dispatch({ type: 'start' });
    t = T0 + MINUTE;
    store.dispatch({ type: 'tick' });
    await flush();
    expect(store.getSnapshot().notice?.text).toBe(SAVE_ERROR_TEXT);
    expect(store.getSnapshot().state.phase).toBe('done');
    expect(persist).toHaveBeenLastCalledWith(expect.objectContaining({ phase: 'done' }));
  });

  it('announces the automatic save after a 60 min pause', async () => {
    let t = T0;
    const store = createStore(oneMinuteState(), () => t, vi.fn(), {
      runEffects: () => Promise.resolve({}),
      newId,
    });
    store.dispatch({ type: 'plusFive' });
    store.dispatch({ type: 'start' });
    store.dispatch({ type: 'plusFive' });
    t = T0 + 1000;
    store.dispatch({ type: 'pause' });
    t = T0 + 1000 + 60 * MINUTE;
    store.dispatch({ type: 'tick' });
    await flush();
    expect(store.getSnapshot().state.phase).toBe('idle');
    expect(store.getSnapshot().notice?.text).toBe(AUTO_SAVE_TEXT);
  });

  describe('subscribeHistory', () => {
    function makeStore(runEffects: EffectRunner): {
      store: ReturnType<typeof createStore>;
      setTime: (t: number) => void;
    } {
      let t = T0;
      const store = createStore(oneMinuteState(), () => t, vi.fn(), { runEffects, newId });
      return { store, setTime: (v) => (t = v) };
    }

    it('notifies after a session run to zero is saved', async () => {
      const { store, setTime } = makeStore(() => Promise.resolve({}));
      const listener = vi.fn();
      store.subscribeHistory(listener);
      store.dispatch({ type: 'start' });
      setTime(T0 + MINUTE);
      store.dispatch({ type: 'tick' });
      await flush();
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('notifies after ending a session early', async () => {
      const { store, setTime } = makeStore(() => Promise.resolve({}));
      const listener = vi.fn();
      store.subscribeHistory(listener);
      store.dispatch({ type: 'start' });
      setTime(T0 + 10_000);
      store.dispatch({ type: 'endEarly' });
      await flush();
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('notifies even when the write fails', async () => {
      const { store, setTime } = makeStore(() => Promise.reject(new Error('quota')));
      const listener = vi.fn();
      store.subscribeHistory(listener);
      store.dispatch({ type: 'start' });
      setTime(T0 + MINUTE);
      store.dispatch({ type: 'tick' });
      await flush();
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('does not notify after unsubscribing', async () => {
      const { store, setTime } = makeStore(() => Promise.resolve({}));
      const listener = vi.fn();
      const unsubscribe = store.subscribeHistory(listener);
      unsubscribe();
      store.dispatch({ type: 'start' });
      setTime(T0 + MINUTE);
      store.dispatch({ type: 'tick' });
      await flush();
      expect(listener).not.toHaveBeenCalled();
    });
  });
});
