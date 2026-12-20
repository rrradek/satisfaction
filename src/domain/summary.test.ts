import { describe, expect, it } from 'vitest';
import type { ProjectTotal } from './aggregate';
import { summaryBars } from './summary';

function total(key: string, seconds: number, deleted = false): ProjectTotal {
  return { key, projectId: key, name: `Name ${key}`, color: '#4f46e5', deleted, seconds };
}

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
