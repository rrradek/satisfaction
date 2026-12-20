import { describe, expect, it } from 'vitest';
import { buildEntry, defaultEntryFields, entryToFields, validateEntry, type EntryFields } from './entries';
import type { Entry } from './entry';
import { createDefaultState, type AppState } from './state';

const at = (h: number, m = 0, day = 15): number => new Date(2026, 5, day, h, m).getTime();
const NOW = at(15);
const projects = createDefaultState().projects;

function fields(start: string, end: string, extra: Partial<EntryFields> = {}): EntryFields {
  return { kind: 'focus', projectId: 'youtube', intent: '', date: '2026-06-15', start, end, ...extra };
}

function stored(id: string, start: number, end: number): Entry {
  return {
    id,
    kind: 'focus',
    start,
    end,
    pausedMs: 0,
    projectId: 'youtube',
    projectName: 'Kanał YouTube',
    projectColor: '#f2801f',
    intent: '',
    source: 'timer',
    createdAt: 0,
    updatedAt: 0,
  };
}

function check(
  f: EntryFields,
  entries: Entry[] = [],
  state: AppState = createDefaultState(),
  now = NOW,
): string | null {
  const entry = buildEntry(f, projects, now, 'new');
  if (!entry) throw new Error('unparsable');
  return validateEntry(entry, { entries, state, now });
}

describe('buildEntry', () => {
  it('moves end to the next day when earlier than start', () => {
    const e = buildEntry(fields('23:30', '00:10'), projects, NOW, 'x');
    expect(e?.end).toBe(at(0, 10, 16));
  });
  it('snapshots the project and clears break fields', () => {
    const e = buildEntry(fields('10:00', '10:25', { intent: 'a' }), projects, NOW, 'x');
    expect(e?.projectName).toBe('Kanał YouTube');
    const b = buildEntry(fields('10:00', '10:05', { kind: 'break', intent: 'a' }), projects, NOW, 'x');
    expect(b).toMatchObject({ projectId: null, projectName: '', intent: '' });
  });
  it('resets pausedMs only when start or end changes', () => {
    const old = { ...stored('e', at(10), at(11)), pausedMs: 5000 };
    expect(buildEntry(fields('10:00', '11:00'), projects, NOW, 'e', old)?.pausedMs).toBe(5000);
    expect(buildEntry(fields('10:00', '11:05'), projects, NOW, 'e', old)?.pausedMs).toBe(0);
  });
  it('keeps exact timestamps and pausedMs on an intent-only edit of a timer entry', () => {
    const start = at(10) + 13_000;
    const end = at(10, 25) + 13_000;
    const old = { ...stored('e', start, end), pausedMs: 7000 };
    const e = buildEntry(fields('10:00', '10:25', { intent: 'new' }), projects, NOW, 'e', old);
    expect(e).toMatchObject({ start, end, pausedMs: 7000, intent: 'new' });
  });
  it('keeps the untouched field exact and resets pausedMs when one field changes', () => {
    const start = at(10) + 13_000;
    const end = at(10, 25) + 13_000;
    const old = { ...stored('e', start, end), pausedMs: 7000 };
    const e = buildEntry(fields('10:00', '10:30'), projects, NOW, 'e', old);
    expect(e).toMatchObject({ start, end: at(10, 30), pausedMs: 0 });
  });
  it('moves an entry to another day on a date-only edit', () => {
    const old = stored('e', at(10), at(10, 25));
    for (const [date, day] of [
      ['2026-06-14', 14],
      ['2026-06-16', 16],
    ] as const) {
      const e = buildEntry(fields('10:00', '10:25', { date }), projects, NOW, 'e', old);
      if (!e) throw new Error('unparsable');
      expect(e).toMatchObject({ start: at(10, 0, day), end: at(10, 25, day) });
      const ctx = { entries: [old], state: createDefaultState(), now: at(15, 0, 20) };
      expect(validateEntry(e, ctx)).toBeNull();
    }
  });
  it('wraps the end to the next day when the start moves past it', () => {
    const old = stored('e', at(10), at(10, 25));
    const e = buildEntry(fields('10:30', '10:25'), projects, NOW, 'e', old);
    if (!e) throw new Error('unparsable');
    expect(e).toMatchObject({ start: at(10, 30), end: at(10, 25, 16), pausedMs: 0 });
  });
  it('does not overlap an adjacent entry sharing the exact boundary', () => {
    const boundary = at(10, 25) + 13_000;
    const brk = { ...stored('b', at(10, 20) + 13_000, boundary), kind: 'break' as const };
    const old = stored('e', boundary, at(10, 50) + 13_000);
    const e = buildEntry(fields('10:25', '10:50', { intent: 'x' }), projects, NOW, 'e', old);
    if (!e) throw new Error('unparsable');
    expect(validateEntry(e, { entries: [brk, old], state: createDefaultState(), now: NOW })).toBeNull();
  });
  it('returns null for unparsable times', () => {
    expect(buildEntry(fields('', '10:00'), projects, NOW, 'x')).toBeNull();
  });
});

describe('validateEntry', () => {
  it('accepts a valid entry', () => {
    expect(check(fields('10:00', '10:25'))).toBeNull();
  });
  it('rejects equal start and end', () => {
    expect(check(fields('10:00', '10:00'))).toBe('Koniec musi być po starcie');
  });
  it('rejects an end in the future', () => {
    expect(check(fields('14:50', '15:10'))).toBe('Wpis nie może kończyć się w przyszłości');
  });
  it('rejects more than 12 hours', () => {
    expect(check(fields('01:00', '13:01'))).toBe('Maksymalnie 12 godzin');
    expect(check(fields('01:00', '13:00'))).toBeNull();
  });
  it('reports overlap with another entry', () => {
    const msg = check(fields('10:30', '11:30'), [stored('a', at(10), at(11))]);
    expect(msg).toBe('Wpis nachodzi na inny (10:00–11:00)');
  });
  it('treats touching ends as no overlap', () => {
    expect(check(fields('11:00', '11:30'), [stored('a', at(10), at(11))])).toBeNull();
    expect(check(fields('09:30', '10:00'), [stored('a', at(10), at(11))])).toBeNull();
  });
  it('does not collide an edited entry with itself', () => {
    const old = stored('a', at(10), at(11));
    const e = buildEntry(fields('10:05', '11:00'), projects, NOW, 'a', old);
    if (!e) throw new Error('unparsable');
    expect(validateEntry(e, { entries: [old], state: createDefaultState(), now: NOW })).toBeNull();
  });
  it('checks the order: future before length', () => {
    expect(check(fields('01:00', '16:00'))).toBe('Wpis nie może kończyć się w przyszłości');
  });
  it('overlaps a running session', () => {
    const state = { ...createDefaultState(), phase: 'run' as const, runStart: at(14, 30) };
    expect(check(fields('14:00', '14:40'), [], state)).toBe('Wpis nachodzi na inny (14:30–15:00)');
    expect(check(fields('14:00', '14:30'), [], state)).toBeNull();
  });
  it('overlaps a paused session', () => {
    const state = {
      ...createDefaultState(),
      phase: 'run' as const,
      runStart: at(14, 30),
      paused: at(14, 45),
    };
    expect(check(fields('14:40', '14:50'), [], state)).toBe('Wpis nachodzi na inny (14:30–15:00)');
  });
  it('occupies runStart..now in done (Q6)', () => {
    const state = {
      ...createDefaultState(),
      phase: 'done' as const,
      runStart: at(14, 0),
      runEnd: at(14, 20),
    };
    expect(check(fields('14:30', '14:50'), [], state)).toBe('Wpis nachodzi na inny (14:00–15:00)');
  });
  it('lets the done entry itself be edited', () => {
    const old = stored('d', at(14), at(14, 20));
    const state = {
      ...createDefaultState(),
      phase: 'done' as const,
      runStart: at(14),
      doneEntryId: 'd',
    };
    const e = buildEntry(fields('14:00', '14:25'), projects, NOW, 'd', old);
    if (!e) throw new Error('unparsable');
    expect(validateEntry(e, { entries: [old], state, now: NOW })).toBeNull();
  });
  it('overlaps a running break', () => {
    const state = {
      ...createDefaultState(),
      phase: 'break' as const,
      brkStart: at(14, 55),
      brkLen: 300,
    };
    expect(check(fields('14:50', '14:58'), [], state)).toBe('Wpis nachodzi na inny (14:55–15:00)');
  });
});

describe('defaultEntryFields', () => {
  it('uses now rounded down to 5 min and start −25 min for today', () => {
    const f = defaultEntryFields(at(9), at(15, 13), 'youtube');
    expect(f).toMatchObject({
      date: '2026-06-15',
      start: '14:45',
      end: '15:10',
      projectId: 'youtube',
      kind: 'focus',
    });
  });
  it('uses 09:00–09:25 for another day', () => {
    const f = defaultEntryFields(at(12, 0, 10), NOW, 'youtube');
    expect(f).toMatchObject({ date: '2026-06-10', start: '09:00', end: '09:25' });
  });
});

describe('entryToFields', () => {
  it('round-trips an entry through the form fields', () => {
    const entry = stored('a', at(10, 5), at(10, 40));
    const f = entryToFields(entry);
    expect(f).toMatchObject({ date: '2026-06-15', start: '10:05', end: '10:40', projectId: 'youtube' });
    expect(buildEntry(f, projects, NOW, 'a', entry)).toMatchObject({ start: entry.start, end: entry.end });
  });

  it('keeps the snapshot of a deleted project when editing', () => {
    const entry = { ...stored('a', at(10), at(11)), projectId: 'gone', projectName: 'Stary', projectColor: '#111111' };
    const built = buildEntry(entryToFields(entry), projects, NOW, 'a', entry);
    expect(built).toMatchObject({ projectId: 'gone', projectName: 'Stary', projectColor: '#111111' });
  });
});
