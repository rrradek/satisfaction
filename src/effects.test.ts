import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Entry } from './domain/entry';
import { createEffectRunner } from './effects';
import { openEntriesDb } from './storage/entriesDb';

function entry(id: string, start: number): Entry {
  return {
    id,
    kind: 'focus',
    start,
    end: start + 60_000,
    pausedMs: 0,
    projectId: 'p',
    projectName: 'P',
    projectColor: '#fff',
    intent: '',
    source: 'timer',
    createdAt: start,
    updatedAt: start,
  };
}

describe('effect runner', () => {
  it('writes an entry once even when catching up repeats it', async () => {
    const db = await openEntriesDb('effects-dedupe');
    const run = createEffectRunner(() => Promise.resolve(db));
    expect(await run({ addEntry: entry('a', 1000) })).toEqual({ entryId: 'a' });
    expect(await run({ addEntry: entry('b', 1000) })).toEqual({ entryId: 'a' });
    expect(await db.getAll()).toHaveLength(1);
    db.close();
  });

  it('deletes an entry', async () => {
    const db = await openEntriesDb('effects-delete');
    const run = createEffectRunner(() => Promise.resolve(db));
    await run({ addEntry: entry('a', 1000) });
    await run({ deleteEntryId: 'a' });
    expect(await db.getAll()).toHaveLength(0);
    db.close();
  });

  it('rejects when the database fails', async () => {
    const run = createEffectRunner(() => Promise.reject(new Error('no db')));
    await expect(run({ addEntry: entry('a', 1) })).rejects.toThrow('no db');
  });
});
