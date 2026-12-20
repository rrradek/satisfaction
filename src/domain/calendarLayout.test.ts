import { describe, expect, it } from 'vitest';
import {
  BLOCK_GAP_PX,
  HOUR_PX_DAY,
  HOUR_PX_WEEK,
  MIN_SESSION_PX,
  blockVisibility,
  layoutDay,
  layoutDays,
} from './calendarLayout';
import type { Entry } from './entry';

const MIN = 60_000;
const day = new Date(2026, 11, 8);
const at = (h: number, m = 0, d = 8): number => new Date(2026, 11, d, h, m).getTime();

function entry(over: Partial<Entry>): Entry {
  return {
    id: 'e',
    kind: 'focus',
    start: at(9),
    end: at(10),
    pausedMs: 0,
    projectId: 'p',
    projectName: 'Snap',
    projectColor: '#112233',
    intent: '',
    source: 'timer',
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

describe('layoutDay', () => {
  it('positions by hour height and leaves a gap', () => {
    const [b] = layoutDay([entry({})], day, HOUR_PX_WEEK, []);
    expect(b.top).toBe(9 * HOUR_PX_WEEK);
    expect(b.height).toBe(HOUR_PX_WEEK - BLOCK_GAP_PX);
    expect(layoutDay([entry({})], day, HOUR_PX_DAY, [])[0].top).toBe(9 * HOUR_PX_DAY);
  });

  it('splits an entry across midnight into two columns', () => {
    const e = entry({ start: at(23), end: at(1, 0, 9) });
    const [c1, c2] = layoutDays([e], day, 2, HOUR_PX_WEEK, []);
    expect(c1.blocks).toHaveLength(1);
    expect(c2.blocks).toHaveLength(1);
    expect(c1.blocks[0].top).toBe(23 * HOUR_PX_WEEK);
    expect(c1.blocks[0].seconds).toBe(3600);
    expect(c2.blocks[0].top).toBe(0);
    expect(c2.blocks[0].height).toBe(HOUR_PX_WEEK - BLOCK_GAP_PX);
  });

  it('gives short sessions at least 18 px', () => {
    const [b] = layoutDay([entry({ end: at(9, 5) })], day, HOUR_PX_WEEK, []);
    expect(b.height).toBe(MIN_SESSION_PX);
  });

  it('keeps a short break at its real height without overlapping the next session', () => {
    const brk = entry({ id: 'b', kind: 'break', start: at(10), end: at(10, 10), projectId: null });
    const next = entry({ id: 'n', start: at(10, 10), end: at(11) });
    const [b, n] = layoutDay([next, brk], day, HOUR_PX_WEEK, []);
    expect(b.entry.id).toBe('b');
    expect(b.height).toBe(8 - BLOCK_GAP_PX);
    expect(b.top + b.height).toBeLessThanOrEqual(n.top - BLOCK_GAP_PX);
  });

  it('gives a very short break at least 2 px', () => {
    const brk = entry({ kind: 'break', end: at(9) + MIN, projectId: null });
    expect(layoutDay([brk], day, HOUR_PX_WEEK, [])[0].height).toBe(2);
  });

  it('uses the live project name and color, or the snapshot when deleted', () => {
    const projects = [{ id: 'p', name: 'Live', color: '#ffffff' }];
    expect(layoutDay([entry({})], day, HOUR_PX_WEEK, projects)[0]).toMatchObject({
      name: 'Live',
      color: '#ffffff',
    });
    expect(layoutDay([entry({})], day, HOUR_PX_WEEK, [])[0]).toMatchObject({
      name: 'Snap',
      color: '#112233',
    });
  });
});

describe('blockVisibility', () => {
  it('hides the duration and break length in narrow columns', () => {
    expect(blockVisibility('focus', 60, 99).duration).toBe(false);
    expect(blockVisibility('focus', 60, 100).duration).toBe(true);
    expect(blockVisibility('break', 30, 99).duration).toBe(false);
    expect(blockVisibility('break', 30, 100).duration).toBe(true);
  });

  it('drops lines from the bottom and shows no break text below 18 px', () => {
    expect(blockVisibility('focus', 18, 200).lines).toBe(1);
    expect(blockVisibility('focus', 40, 200).lines).toBe(2);
    expect(blockVisibility('focus', 100, 200).lines).toBe(3);
    expect(blockVisibility('break', 17, 200)).toEqual({ lines: 0, duration: false });
  });
});
