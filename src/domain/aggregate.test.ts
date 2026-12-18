import { describe, expect, it } from 'vitest';
import { aggregate, localDayRange, resolveEntryDisplay, todayDots, workedSecondsInRange } from './aggregate';
import type { Entry } from './entry';

const MIN = 60_000;
const HOUR = 60 * MIN;
const projects = [{ id: 'a', name: 'Alpha', color: '#4f46e5' }];

function entry(over: Partial<Entry>): Entry {
  return {
    id: 'e',
    kind: 'focus',
    start: 0,
    end: HOUR,
    pausedMs: 0,
    projectId: 'a',
    projectName: 'Old',
    projectColor: '#000000',
    intent: '',
    source: 'timer',
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

describe('aggregate', () => {
  const midnight = localDayRange(new Date(2026, 11, 8, 12).getTime());

  it('splits an entry across midnight proportionally (§22 #5)', () => {
    const e = entry({ start: midnight.to - 30 * MIN, end: midnight.to + 90 * MIN });
    const before = aggregate([e], midnight.from, midnight.to, projects);
    const after = aggregate([e], midnight.to, midnight.to + 24 * HOUR, projects);
    expect(before.focusSeconds).toBeCloseTo(30 * 60);
    expect(after.focusSeconds).toBeCloseTo(90 * 60);
    expect(before.focusSeconds + after.focusSeconds).toBeCloseTo(120 * 60);
    expect(before.sessions).toBe(1);
    expect(after.sessions).toBe(0);
  });

  it('subtracts pauses, spread proportionally', () => {
    const e = entry({ start: midnight.to - HOUR, end: midnight.to + HOUR, pausedMs: 20 * MIN });
    expect(workedSecondsInRange(e, midnight.from, midnight.to)).toBeCloseTo(50 * 60);
    expect(aggregate([e], midnight.from, midnight.to + HOUR, projects).focusSeconds).toBeCloseTo(100 * 60);
  });

  it('groups a deleted project separately with its snapshot name', () => {
    const live = entry({ id: '1', start: midnight.from, end: midnight.from + HOUR });
    const gone = entry({
      id: '2',
      projectId: 'x',
      projectName: 'Removed',
      projectColor: '#4f46e5',
      start: midnight.from + HOUR,
      end: midnight.from + 2 * HOUR,
    });
    const result = aggregate([live, gone], midnight.from, midnight.to, projects);
    expect(result.byProject).toHaveLength(2);
    expect(result.byProject.find((g) => g.deleted)?.name).toBe('Removed');
    expect(result.byProject.find((g) => !g.deleted)?.name).toBe('Alpha');
    expect(result.focusSeconds).toBe(7200);
  });

  it('counts breaks apart from focus time', () => {
    const b = entry({
      kind: 'break',
      projectId: null,
      projectName: '',
      projectColor: '',
      start: midnight.from,
      end: midnight.from + 5 * MIN,
    });
    const result = aggregate([b], midnight.from, midnight.to, projects);
    expect(result.breakSeconds).toBe(300);
    expect(result.focusSeconds).toBe(0);
    expect(result.sessions).toBe(0);
  });

  it('resolves the current project name and color over the snapshot', () => {
    expect(resolveEntryDisplay(entry({}), projects)).toEqual({
      name: 'Alpha',
      color: '#4f46e5',
      deleted: false,
    });
  });
});

describe('todayDots', () => {
  const now = new Date(2026, 11, 8, 12).getTime();
  const { from, to } = localDayRange(now);

  it('shows at least 8 dots and counts focus entries starting today', () => {
    const entries = [
      entry({ id: '1', start: from + HOUR, end: from + 2 * HOUR }),
      entry({ id: '2', kind: 'break', start: from + 2 * HOUR, end: from + 3 * HOUR }),
      entry({ id: '3', start: from - HOUR, end: from + HOUR }),
    ];
    const dots = todayDots(entries, now);
    expect(dots.sessions.map((e) => e.id)).toEqual(['1']);
    expect(dots.total).toBe(8);
  });

  it('grows past 8 and resets after midnight', () => {
    const entries = Array.from({ length: 10 }, (_, i) =>
      entry({ id: String(i), start: from + i * 10 * MIN, end: from + (i + 1) * 10 * MIN }),
    );
    expect(todayDots(entries, now).total).toBe(10);
    const next = todayDots(entries, to + MIN);
    expect(next.sessions).toHaveLength(0);
    expect(next.total).toBe(8);
  });
});
