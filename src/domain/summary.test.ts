import { describe, expect, it } from 'vitest';
import { aggregate, localDayRange, type ProjectTotal } from './aggregate';
import type { Entry } from './entry';
import { hasFocusWork, summaryBars } from './summary';

const MIN = 60_000;
const HOUR = 60 * MIN;

function total(key: string, seconds: number, deleted = false): ProjectTotal {
  return { key, projectId: key, name: `Name ${key}`, color: '#4f46e5', deleted, seconds };
}

function focusEntry(over: Partial<Entry>): Entry {
  return {
    id: 'e',
    kind: 'focus',
    start: 0,
    end: HOUR,
    pausedMs: 0,
    projectId: 'a',
    projectName: 'Alpha',
    projectColor: '#4f46e5',
    intent: '',
    source: 'timer',
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

describe('hasFocusWork', () => {
  const day = localDayRange(new Date(2026, 11, 8, 12).getTime());
  const projects = [{ id: 'a', name: 'Alpha', color: '#4f46e5' }];

  it('is false for a range without entries', () => {
    expect(hasFocusWork(aggregate([], day.from, day.to, projects))).toBe(false);
  });

  it('is true for a session that starts before the range and ends inside it', () => {
    // Mon 23:50 → Tue 00:30: the session starts before the day view of Tuesday.
    const crossing = focusEntry({ start: day.from - 10 * MIN, end: day.from + 30 * MIN });
    const totals = aggregate([crossing], day.from, day.to, projects);
    expect(totals.sessions).toBe(0);
    expect(totals.focusSeconds).toBeCloseTo(30 * 60);
    expect(totals.byProject).toHaveLength(1);
    expect(hasFocusWork(totals)).toBe(true);
  });

  it('is false when only breaks are in the range', () => {
    const brk = focusEntry({ kind: 'break', projectId: null, projectName: '', projectColor: '', start: day.from, end: day.from + HOUR });
    expect(hasFocusWork(aggregate([brk], day.from, day.to, projects))).toBe(false);
  });
});

describe('summaryBars', () => {
  it('scales every bar to the largest project', () => {
    const bars = summaryBars([total('a', 7200), total('b', 3600), total('c', 1800)]);
    expect(bars.map((b) => b.percent)).toEqual([100, 50, 25]);
  });

  it('keeps the order and the seconds of the aggregate', () => {
    const bars = summaryBars([total('a', 7200), total('b', 3600)]);
    expect(bars.map((b) => [b.key, b.seconds])).toEqual([
      ['a', 7200],
      ['b', 3600],
    ]);
  });

  it('keeps the name, color and deleted flag of a deleted project', () => {
    const [bar] = summaryBars([total('deleted:x', 60, true)]);
    expect(bar).toMatchObject({ name: 'Name deleted:x', color: '#4f46e5', deleted: true, percent: 100 });
  });

  it('returns no bars for an empty range and never divides by zero', () => {
    expect(summaryBars([])).toEqual([]);
    expect(summaryBars([total('a', 0)])[0].percent).toBe(0);
  });
});
