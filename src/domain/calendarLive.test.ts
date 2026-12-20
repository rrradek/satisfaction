import { describe, expect, it } from 'vitest';
import {
  BLOCK_GAP_PX,
  HOUR_PX_DAY,
  initialScrollTop,
  layoutDay,
  layoutDays,
  liveSpan,
  stripeGeometry,
} from './calendarLayout';
import type { Entry } from './entry';
import { createDefaultState } from './state';

const MIN = 60_000;
const day = new Date(2026, 11, 8);
const at = (h: number, m = 0): number => new Date(2026, 11, 8, h, m).getTime();

const base = {
  ...createDefaultState(),
  phase: 'run' as const,
  runStart: at(10),
  runEnd: at(10, 45),
  planned: 2700,
  intent: 'Write',
};

function entry(start: number, end: number): Entry {
  return {
    id: 'e',
    kind: 'focus',
    start,
    end,
    pausedMs: 0,
    projectId: 'p',
    projectName: 'Snap',
    projectColor: '#112233',
    intent: '',
    source: 'timer',
    createdAt: 0,
    updatedAt: 0,
  };
}

describe('liveSpan', () => {
  it('grows a running session up to now with a striped part to the end', () => {
    const span = liveSpan(base, at(10, 20));
    expect(span?.entry.start).toBe(at(10));
    expect(span?.entry.end).toBe(at(10, 20));
    expect(span?.expectedEnd).toBe(at(10, 45));
    const blocks = layoutDay([span!.entry], day, HOUR_PX_DAY, base.projects);
    expect(blocks[0].height).toBeCloseTo((20 / 60) * HOUR_PX_DAY - BLOCK_GAP_PX);
    const stripe = stripeGeometry(span!, day, HOUR_PX_DAY);
    expect(stripe?.top).toBeCloseTo((10 + 20 / 60) * HOUR_PX_DAY);
    expect(stripe?.height).toBeCloseTo((25 / 60) * HOUR_PX_DAY);
  });

  it('moves the expected end live while paused', () => {
    const span = liveSpan({ ...base, paused: at(10, 20) }, at(10, 30));
    expect(span?.entry.pausedMs).toBe(10 * MIN);
    expect(span?.expectedEnd).toBe(at(10, 55));
  });

  it('has no striped part for a break over plan, and no span in idle or done', () => {
    const brk = { ...createDefaultState(), phase: 'break' as const, brkStart: at(11), brkLen: 300 };
    expect(liveSpan(brk, at(11, 2))?.expectedEnd).toBe(at(11, 5));
    expect(liveSpan(brk, at(11, 7))?.expectedEnd).toBeNull();
    expect(liveSpan(brk, at(11, 7))?.entry.kind).toBe('break');
    expect(liveSpan({ ...base, phase: 'done' }, at(11))).toBeNull();
    expect(liveSpan(createDefaultState(), at(11))).toBeNull();
  });
});

describe('initialScrollTop', () => {
  const todayStart = day.getTime();
  const cols = (entries: Entry[]) => layoutDays(entries, day, 1, HOUR_PX_DAY, []);
  const px = (h: number): number => h * HOUR_PX_DAY;

  it('takes the earlier of now − 2 h and the first entry', () => {
    const early = cols([entry(at(9), at(10))]);
    const late = cols([entry(at(14), at(15))]);
    expect(initialScrollTop(early, todayStart, at(15), HOUR_PX_DAY)).toBeCloseTo(px(9));
    expect(initialScrollTop(late, todayStart, at(15), HOUR_PX_DAY)).toBeCloseTo(px(13));
    expect(initialScrollTop(cols([]), todayStart, at(15), HOUR_PX_DAY)).toBeCloseTo(px(13));
  });

  it('falls back to 07:00 without entries outside today', () => {
    expect(initialScrollTop(cols([]), todayStart + 3 * 86_400_000, at(15), HOUR_PX_DAY)).toBe(px(7));
  });
});
