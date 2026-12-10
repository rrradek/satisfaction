import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import type { Entry } from '../domain/entry';
import { workedSeconds } from '../domain/entry';
import { openEntriesDb, type EntriesDb } from './entriesDb';

const H = 3600_000;
const T0 = Date.UTC(2025, 0, 10, 12, 0, 0);

function entry(id: string, start: number, end: number, extra: Partial<Entry> = {}): Entry {
  return {
    id,
    kind: 'focus',
    start,
    end,
    pausedMs: 0,
    projectId: 'p1',
    projectName: 'Work',
    projectColor: '#fff',
    intent: '',
    source: 'timer',
    createdAt: start,
    updatedAt: start,
    ...extra,
  };
}

let db: EntriesDb;

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  db = await openEntriesDb();
});

afterEach(() => db.close());

describe('entriesDb', () => {
  it('puts, reads and deletes entries', async () => {
    await db.put(entry('a', T0, T0 + H));
    await db.put(entry('a', T0, T0 + 2 * H));
    const all = await db.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].end).toBe(T0 + 2 * H);
    await db.delete('a');
    expect(await db.getAll()).toEqual([]);
  });

  it('getInRange includes entries starting up to 12 h before the range if they overlap', async () => {
    const from = T0;
    const to = T0 + 24 * H;
    await db.put(entry('overlap', from - 3 * H, from + H));
    await db.put(entry('before', from - 3 * H, from - H));
    await db.put(entry('touching', from - H, from));
    await db.put(entry('inside', from + H, from + 2 * H));
    await db.put(entry('after', to, to + H));
    await db.put(entry('crossing-end', to - H, to + H));
    const ids = (await db.getInRange(from, to)).map((e) => e.id).sort();
    expect(ids).toEqual(['crossing-end', 'inside', 'overlap']);
  });

  it('getInRange finds a 12 h entry starting exactly 12 h before the range', async () => {
    await db.put(entry('long', T0 - 12 * H, T0 + 1000));
    expect((await db.getInRange(T0, T0 + H)).map((e) => e.id)).toEqual(['long']);
  });

  it('findTimerEntryByStart ignores manual entries', async () => {
    await db.put(entry('m', T0, T0 + H, { source: 'manual' }));
    expect(await db.findTimerEntryByStart(T0)).toBeUndefined();
    await db.put(entry('t', T0, T0 + H));
    expect((await db.findTimerEntryByStart(T0))?.id).toBe('t');
    expect(await db.findTimerEntryByStart(T0 + 1)).toBeUndefined();
  });

  it('replaceAll replaces the whole content', async () => {
    await db.put(entry('old', T0, T0 + H));
    await db.replaceAll([entry('n1', T0, T0 + H), entry('n2', T0 + H, T0 + 2 * H)]);
    expect((await db.getAll()).map((e) => e.id).sort()).toEqual(['n1', 'n2']);
  });

  it('replaceAll is atomic: an error midway leaves data unchanged', async () => {
    await db.put(entry('old', T0, T0 + H));
    const broken = { ...entry('x', T0, T0 + H), id: undefined } as unknown as Entry;
    await expect(db.replaceAll([entry('n1', T0, T0 + H), broken])).rejects.toBeDefined();
    expect((await db.getAll()).map((e) => e.id)).toEqual(['old']);
  });

  it('snapshotProject writes name and color only into that project entries', async () => {
    await db.put(entry('a', T0, T0 + H));
    await db.put(entry('b', T0, T0 + H, { projectId: 'p2', projectName: 'Other' }));
    await db.snapshotProject('p1', 'Renamed', '#123456');
    const all = await db.getAll();
    const a = all.find((e) => e.id === 'a');
    const b = all.find((e) => e.id === 'b');
    expect(a?.projectName).toBe('Renamed');
    expect(a?.projectColor).toBe('#123456');
    expect(b?.projectName).toBe('Other');
  });
});

describe('workedSeconds', () => {
  it('subtracts pauses', () => {
    expect(workedSeconds({ start: 0, end: 600_000, pausedMs: 60_000 })).toBe(540);
  });
});
