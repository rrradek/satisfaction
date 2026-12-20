import { describe, expect, it } from 'vitest';
import { addDays, rangeLabel, shiftAnchor, startOfWeek, viewRange } from './calendarRange';

// 10 December 2026 is a Thursday.
const THU = new Date(2026, 11, 10, 15, 30);

describe('viewRange', () => {
  it('day is the single day', () => {
    expect(viewRange('day', THU)).toEqual({ from: new Date(2026, 11, 10), to: new Date(2026, 11, 10) });
  });
  it('week runs Monday to Sunday', () => {
    expect(viewRange('week', THU)).toEqual({ from: new Date(2026, 11, 7), to: new Date(2026, 11, 13) });
    expect(startOfWeek(new Date(2026, 11, 13))).toEqual(new Date(2026, 11, 7));
    expect(startOfWeek(new Date(2026, 11, 7))).toEqual(new Date(2026, 11, 7));
  });
  it('month is padded to whole weeks', () => {
    // December 2026: 1 Dec is Tuesday, 31 Dec is Thursday → 30 Nov … 3 Jan.
    expect(viewRange('month', THU)).toEqual({ from: new Date(2026, 10, 30), to: new Date(2027, 0, 3) });
    // August 2026: 1 Aug is Saturday, 31 Aug Monday → 6 weeks.
    expect(viewRange('month', new Date(2026, 7, 15))).toEqual({
      from: new Date(2026, 6, 27),
      to: new Date(2026, 8, 6),
    });
  });
});

describe('shiftAnchor', () => {
  it('moves by a day, a week or a month', () => {
    expect(shiftAnchor('day', THU, 1)).toEqual(new Date(2026, 11, 11));
    expect(shiftAnchor('week', THU, -1)).toEqual(new Date(2026, 11, 3));
    expect(shiftAnchor('month', THU, 1)).toEqual(new Date(2027, 0, 10));
  });
  it('clamps the day in shorter months', () => {
    expect(shiftAnchor('month', new Date(2026, 0, 31), 1)).toEqual(new Date(2026, 1, 28));
  });
  it('addDays crosses year ends', () => {
    expect(addDays(new Date(2026, 11, 31), 1)).toEqual(new Date(2027, 0, 1));
  });
});

describe('rangeLabel', () => {
  it('labels the three views', () => {
    expect(rangeLabel('week', new Date(2026, 11, 10))).toBe('7–13 grudnia 2026');
    expect(rangeLabel('week', new Date(2026, 11, 8))).toBe('7–13 grudnia 2026');
    expect(rangeLabel('month', THU)).toBe('Grudzień 2026');
    expect(rangeLabel('day', new Date(2026, 11, 14))).toBe('poniedziałek, 14 grudnia');
  });
  it('labels a week across months and years', () => {
    expect(rangeLabel('week', new Date(2026, 10, 30))).toBe('30 listopada – 6 grudnia 2026');
    expect(rangeLabel('week', new Date(2026, 11, 30))).toBe('28 grudnia 2026 – 3 stycznia 2027');
  });
});
