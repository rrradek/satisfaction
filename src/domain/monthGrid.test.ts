import { describe, expect, it } from 'vitest';
import { aggregate } from './aggregate';
import { viewRange } from './calendarRange';
import type { Entry } from './entry';
import { buildMonthCells } from './monthGrid';

const PROJECTS = [
  { id: 'a', name: 'A', color: '#111111' },
  { id: 'b', name: 'B', color: '#222222' },
];
const ANCHOR = new Date(2026, 11, 10);
const RANGE = viewRange('month', ANCHOR);
const TODAY = new Date(2026, 11, 10).getTime();

function entry(id: string, projectId: string, start: Date, end: Date, kind: Entry['kind'] = 'focus'): Entry {
  return {
    id,
    kind,
    start: start.getTime(),
    end: end.getTime(),
    pausedMs: 0,
    projectId: kind === 'focus' ? projectId : null,
    projectName: '',
    projectColor: '',
    intent: '',
    source: 'manual',
    createdAt: 0,
    updatedAt: 0,
  };
}

describe('buildMonthCells', () => {
  it('covers whole weeks from Monday and marks month and today', () => {
    const cells = buildMonthCells([], RANGE, ANCHOR, PROJECTS, TODAY);
    expect(cells).toHaveLength(35);
    expect(cells[0].date).toEqual(new Date(2026, 10, 30));
    expect(cells[0].inMonth).toBe(false);
    expect(cells.filter((c) => c.isToday).map((c) => c.date.getDate())).toEqual([10]);
    expect(cells.every((c) => c.seconds === 0 && c.segments.length === 0)).toBe(true);
  });

  it('splits an entry across midnight consistently with aggregate', () => {
    const e = entry('1', 'a', new Date(2026, 11, 9, 23, 0), new Date(2026, 11, 10, 1, 0));
    const cells = buildMonthCells([e], RANGE, ANCHOR, PROJECTS, TODAY);
    for (const cell of cells) {
      const next = new Date(cell.date.getFullYear(), cell.date.getMonth(), cell.date.getDate() + 1).getTime();
      const expected = aggregate([e], cell.start, next, PROJECTS);
      expect(cell.seconds).toBeCloseTo(expected.focusSeconds, 6);
    }
    expect(cells.find((c) => c.date.getDate() === 9)?.seconds).toBe(3600);
    expect(cells.find((c) => c.date.getDate() === 10)?.seconds).toBe(3600);
  });

  it('ignores breaks and splits the bar by project proportionally', () => {
    const at = (h: number, m = 0): Date => new Date(2026, 11, 3, h, m);
    const cells = buildMonthCells(
      [
        entry('1', 'a', at(9), at(9, 30)),
        entry('2', 'b', at(10), at(10, 10)),
        entry('3', 'a', at(11), at(11, 5), 'break'),
      ],
      RANGE,
      ANCHOR,
      PROJECTS,
      TODAY,
    );
    const cell = cells.find((c) => c.date.getDate() === 3 && c.inMonth);
    expect(cell?.seconds).toBe(2400);
    expect(cell?.segments.map((s) => [s.color, Math.round(s.percent)])).toEqual([
      ['#111111', 75],
      ['#222222', 25],
    ]);
  });

  it('counts the in-range part of an entry that started before the range', () => {
    const e = entry('1', 'a', new Date(2026, 10, 29, 23, 0), new Date(2026, 10, 30, 1, 0));
    const cells = buildMonthCells([e], RANGE, ANCHOR, PROJECTS, TODAY);
    expect(cells[0].seconds).toBe(3600);
  });
});
