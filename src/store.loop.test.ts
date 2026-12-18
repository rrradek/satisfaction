import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultState } from './domain/state';
import { createEffectRunner } from './effects';
import { openEntriesDb } from './storage/entriesDb';
import { createStore } from './store';

const MINUTE = 60_000;
const T0 = 1_700_000_000_000;

let counter = 0;
const newId = (): string => `loop-${(counter += 1)}`;

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 20));
}

describe('full timer loop (§14.2)', () => {
  it('idle → run → done → +5 → done → break → +5 → idle leaves one focus and one break entry', async () => {
    const db = await openEntriesDb('store-loop-1');
    let t = T0;
    const store = createStore({ ...createDefaultState(), dur: 60, planned: 60 }, () => t, vi.fn(), {
      runEffects: createEffectRunner(() => Promise.resolve(db)),
      newId,
    });

    store.dispatch({ type: 'start' });
    t = T0 + MINUTE;
    store.dispatch({ type: 'tick' });
    await flush();
    expect(store.getSnapshot().state.phase).toBe('done');
    expect(await db.getAll()).toHaveLength(1);

    // „+5 min skupienia” deletes the entry and returns to run.
    t = T0 + MINUTE + 30_000;
    store.dispatch({ type: 'plusFiveFocus' });
    await flush();
    expect(store.getSnapshot().state.phase).toBe('run');
    expect(await db.getAll()).toHaveLength(0);

    // The session ends again and is written once, with the whole time.
    t = T0 + MINUTE + 30_000 + 5 * MINUTE;
    store.dispatch({ type: 'tick' });
    await flush();
    const focus = await db.getAll();
    expect(focus).toHaveLength(1);
    expect(focus[0]).toMatchObject({ kind: 'focus', start: T0, end: t });

    // „Przerwa 5 min”, „+5 min przerwy”, „Zacznij nową sesję”.
    const breakStart = t;
    store.dispatch({ type: 'startBreak' });
    expect(store.getSnapshot().state.phase).toBe('break');
    t = breakStart + 2 * MINUTE;
    store.dispatch({ type: 'plusFiveBreak' });
    t = breakStart + 4 * MINUTE;
    store.dispatch({ type: 'endBreak' });
    await flush();
    expect(store.getSnapshot().state.phase).toBe('idle');
    const entries = await db.getAll();
    expect(entries.map((e) => e.kind).sort()).toEqual(['break', 'focus']);
    expect(entries.find((e) => e.kind === 'break')).toMatchObject({ start: breakStart, end: t });
    db.close();
  });

  it('„Pomiń przerwę” leaves the focus entry and writes no break', async () => {
    const db = await openEntriesDb('store-loop-2');
    let t = T0;
    const store = createStore({ ...createDefaultState(), dur: 60, planned: 60 }, () => t, vi.fn(), {
      runEffects: createEffectRunner(() => Promise.resolve(db)),
      newId,
    });
    store.dispatch({ type: 'start' });
    t = T0 + MINUTE;
    store.dispatch({ type: 'tick' });
    await flush();
    store.dispatch({ type: 'skipBreak' });
    await flush();
    expect(store.getSnapshot().state.phase).toBe('idle');
    expect((await db.getAll()).map((e) => e.kind)).toEqual(['focus']);
    db.close();
  });
});
