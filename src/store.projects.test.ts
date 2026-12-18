import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Entry } from './domain/entry';
import { createDefaultState } from './domain/state';
import { openEntriesDb, type EntriesDb } from './storage/entriesDb';
import { createStore } from './store';

function entry(id: string, projectId: string): Entry {
  return {
    id,
    kind: 'focus',
    start: 1000,
    end: 2000,
    pausedMs: 0,
    projectId,
    projectName: 'Old',
    projectColor: '#000000',
    intent: '',
    source: 'timer',
    createdAt: 1000,
    updatedAt: 1000,
  };
}

let db: EntriesDb;

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  db = await openEntriesDb('store-projects');
});

afterEach(() => {
  db.close();
});

describe('deleting a project', () => {
  it('snapshots its entries with the last name and color, then removes the project', async () => {
    await db.put(entry('a', 'youtube'));
    await db.put(entry('b', 'focus-doubler'));
    const persist = vi.fn();
    const store = createStore(createDefaultState(), () => 5000, persist, {
      runEffects: () => Promise.resolve({}),
      newId: () => 'id',
      getDb: () => Promise.resolve(db),
    });
    store.dispatch({ type: 'deleteProject', id: 'youtube' });
    await vi.waitFor(() => expect(store.getSnapshot().state.projects).toHaveLength(1));
    const all = await db.getAll();
    const a = all.find((e) => e.id === 'a');
    const b = all.find((e) => e.id === 'b');
    expect(a).toMatchObject({ projectId: 'youtube', projectName: 'Kanał YouTube', projectColor: '#f2801f' });
    expect(b).toMatchObject({ projectName: 'Old', projectColor: '#000000' });
    expect(persist).toHaveBeenLastCalledWith(store.getSnapshot().state);
  });

  it('selects the first project when the selected one is deleted', async () => {
    const state = { ...createDefaultState(), pid: 'youtube' };
    const store = createStore(state, () => 5000, vi.fn(), {
      runEffects: () => Promise.resolve({}),
      newId: () => 'id',
      getDb: () => Promise.resolve(db),
    });
    store.dispatch({ type: 'deleteProject', id: 'youtube' });
    await vi.waitFor(() => expect(store.getSnapshot().state.pid).toBe('focus-doubler'));
  });

  it('notifies history listeners once the snapshot is written', async () => {
    await db.put(entry('a', 'youtube'));
    const store = createStore(createDefaultState(), () => 5000, vi.fn(), {
      runEffects: () => Promise.resolve({}),
      newId: () => 'id',
      getDb: () => Promise.resolve(db),
    });
    const listener = vi.fn();
    store.subscribeHistory(listener);
    store.dispatch({ type: 'deleteProject', id: 'youtube' });
    await vi.waitFor(() => expect(store.getSnapshot().state.projects).toHaveLength(1));
    expect(listener).toHaveBeenCalledTimes(1);
    expect((await db.getAll())[0]).toMatchObject({ projectName: 'Kanał YouTube' });
  });
});
