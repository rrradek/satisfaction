import { describe, expect, it } from 'vitest';
import { generateEntries } from './seedEntries';

const PROJECTS = [
  { id: 'a', name: 'A', color: '#111111' },
  { id: 'b', name: 'B', color: '#222222' },
];

describe('generateEntries', () => {
  it('generates the requested number of valid, non-overlapping entries in the past', () => {
    const now = new Date(2026, 11, 20, 12, 0).getTime();
    const entries = generateEntries(5000, now, PROJECTS);
    expect(entries).toHaveLength(5000);
    expect(new Set(entries.map((e) => e.id)).size).toBe(5000);
    const sorted = [...entries].sort((x, y) => x.start - y.start);
    sorted.forEach((e, i) => {
      expect(e.end).toBeGreaterThan(e.start);
      expect(e.end).toBeLessThanOrEqual(now);
      if (i > 0) expect(e.start).toBeGreaterThanOrEqual(sorted[i - 1].end);
    });
  });
});
