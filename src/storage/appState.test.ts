import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultState } from '../domain/state';
import { loadState, saveState, STATE_KEY } from './appState';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

describe('appState storage', () => {
  let storage: Storage;
  beforeEach(() => {
    storage = memoryStorage();
  });

  it('returns defaults for a missing key', () => {
    expect(loadState(storage)).toEqual(createDefaultState());
  });

  it('has the spec defaults', () => {
    const s = createDefaultState();
    expect(s.projects.map((p) => p.name)).toEqual(['Focus Doubler', 'Kanał YouTube']);
    expect([s.dur, s.remEvery, s.calView]).toEqual([2700, 10, 'week']);
  });

  it.each(['not json', 'null', '[]', '"x"', '42'])('returns defaults for corrupt value %s', (v) => {
    storage.setItem(STATE_KEY, v);
    expect(loadState(storage)).toEqual(createDefaultState());
  });

  it('round-trips a saved state', () => {
    const s = { ...createDefaultState(), dur: 600, intent: 'Pisanie', phase: 'run' as const, runStart: 5 };
    expect(saveState(s, storage)).toBe(true);
    expect(loadState(storage)).toEqual(s);
  });

  it('drops fields with wrong types and fixes dangling pid', () => {
    storage.setItem(STATE_KEY, JSON.stringify({ dur: 'x', pid: 'gone', phase: 'weird', remEvery: 5 }));
    const s = loadState(storage);
    expect(s.dur).toBe(2700);
    expect(s.remEvery).toBe(5);
    expect(s.phase).toBe('idle');
    expect(s.pid).toBe(s.projects[0].id);
  });

  it('does not throw when storage throws', () => {
    const bad = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
    } as unknown as Storage;
    expect(loadState(bad)).toEqual(createDefaultState());
    expect(saveState(createDefaultState(), bad)).toBe(false);
  });
});
