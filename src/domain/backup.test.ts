import { describe, expect, it } from 'vitest';
import { backupFileName, buildBackup, idleState, importConfirmText, parseBackup } from './backup';
import type { Entry } from './entry';
import { createDefaultState } from './state';

const T0 = new Date(2025, 2, 5, 10, 0).getTime();
const H = 3600_000;

function entry(id: string, patch: Partial<Entry> = {}): Entry {
  return {
    id,
    kind: 'focus',
    start: T0,
    end: T0 + H,
    pausedMs: 0,
    projectId: 'youtube',
    projectName: 'Kanał YouTube',
    projectColor: '#f2801f',
    intent: '',
    source: 'timer',
    createdAt: T0,
    updatedAt: T0,
    ...patch,
  };
}

function text(patch: Record<string, unknown> = {}): string {
  const file = buildBackup(createDefaultState(), [entry('a')], T0);
  return JSON.stringify({ ...file, ...patch });
}

describe('backup', () => {
  it('round-trips a valid backup', () => {
    const file = buildBackup(
      createDefaultState(),
      [entry('a'), entry('b', { start: T0 + 2 * H, end: T0 + 3 * H })],
      T0,
    );
    expect(parseBackup(JSON.stringify(file))).toEqual(file);
  });

  it('rejects wrong app, version and non-JSON', () => {
    expect(parseBackup(text({ app: 'other' }))).toBeNull();
    expect(parseBackup(text({ version: 2 }))).toBeNull();
    expect(parseBackup('not json')).toBeNull();
    expect(parseBackup('[]')).toBeNull();
  });

  it('rejects an entry with end <= start', () => {
    expect(parseBackup(text({ entries: [entry('a', { end: T0 })] }))).toBeNull();
    expect(parseBackup(text({ entries: [entry('a', { end: T0 - 1 })] }))).toBeNull();
  });

  it('rejects malformed entries and duplicate ids', () => {
    expect(parseBackup(text({ entries: [{ id: 'x' }] }))).toBeNull();
    expect(parseBackup(text({ entries: [entry('a'), entry('a')] }))).toBeNull();
  });

  it('rejects missing or mistyped state fields', () => {
    const state: Record<string, unknown> = { ...createDefaultState() };
    delete state.remEvery;
    expect(parseBackup(text({ state }))).toBeNull();
    expect(parseBackup(text({ state: { ...createDefaultState(), dur: 'x' } }))).toBeNull();
    expect(parseBackup(text({ state: { ...createDefaultState(), projects: [] } }))).toBeNull();
    expect(parseBackup(text({ state: { ...createDefaultState(), pid: 'nope' } }))).toBeNull();
    expect(parseBackup(text({ state: null }))).toBeNull();
  });

  it('forces the restored state to idle', () => {
    const s = { ...createDefaultState(), phase: 'run' as const, runStart: 1, runEnd: 2, pausedTotal: 5 };
    const idle = idleState(s);
    expect(idle.phase).toBe('idle');
    expect(idle.runStart).toBeNull();
    expect(idle.pausedTotal).toBe(0);
    expect(idle.dur).toBe(s.dur);
  });

  it('builds file name and confirmation text', () => {
    expect(backupFileName(T0)).toBe('satisfaction-kopia-2025-03-05.json');
    const file = buildBackup(createDefaultState(), [entry('a')], T0);
    expect(importConfirmText(7, file)).toBe(
      'Import zastąpi wszystkie obecne dane (7 wpisów) kopią z 05.03.2025 (1 wpisów).',
    );
  });
});
