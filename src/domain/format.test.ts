import { describe, expect, it } from 'vitest';
import {
  colorOn,
  formatClock,
  formatCountdown,
  formatDayLabel,
  formatMonthLabel,
  formatRangeLabel,
  formatTimeOfDay,
  formatWeekdayHeader,
  formatWorkDuration,
  luminance,
  pluralSession,
} from './format';
import { PROJECT_COLORS } from './projects';

describe('formatClock', () => {
  it('formats mm:ss below one hour', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(65)).toBe('01:05');
    expect(formatClock(59 * 60 + 59)).toBe('59:59');
  });

  it('formats h:mm:ss from one hour on', () => {
    expect(formatClock(3600)).toBe('1:00:00');
    expect(formatClock(3725)).toBe('1:02:05');
  });

  it('truncates fractions and clamps negatives to zero', () => {
    expect(formatClock(5.9)).toBe('00:05');
    expect(formatClock(-3)).toBe('00:00');
  });
});

describe('formatCountdown', () => {
  it('rounds seconds up while counting down', () => {
    expect(formatCountdown(2700_000)).toBe('45:00');
    expect(formatCountdown(2_999)).toBe('00:03');
    expect(formatCountdown(2_000)).toBe('00:02');
    expect(formatCountdown(1)).toBe('00:01');
  });

  it('shows zero when time is over', () => {
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(-500)).toBe('00:00');
  });

  it('switches to h:mm:ss from one hour', () => {
    expect(formatCountdown(3_600_000 + 1)).toBe('1:00:01');
  });
});

describe('formatTimeOfDay', () => {
  it('formats local HH:MM with leading zeros', () => {
    expect(formatTimeOfDay(new Date(2026, 11, 8, 9, 5).getTime())).toBe('09:05');
    expect(formatTimeOfDay(new Date(2026, 11, 8, 23, 47).getTime())).toBe('23:47');
  });
});

describe('formatWorkDuration', () => {
  it('uses a minimum of 1 min', () => {
    expect(formatWorkDuration(0)).toBe('1 min');
    expect(formatWorkDuration(20)).toBe('1 min');
  });

  it('formats minutes below one hour', () => {
    expect(formatWorkDuration(33 * 60)).toBe('33 min');
  });

  it('formats hours with padded minutes', () => {
    expect(formatWorkDuration(3900)).toBe('1 h 05 min');
    expect(formatWorkDuration(18 * 3600 + 40 * 60)).toBe('18 h 40 min');
  });

  it('rounds to full minutes', () => {
    expect(formatWorkDuration(29)).toBe('1 min');
    expect(formatWorkDuration(30)).toBe('1 min');
    expect(formatWorkDuration(89)).toBe('1 min');
    expect(formatWorkDuration(90)).toBe('2 min');
  });
});

describe('pluralSession', () => {
  it.each([
    [1, 'sesja'],
    [2, 'sesje'],
    [3, 'sesje'],
    [4, 'sesje'],
    [5, 'sesji'],
    [12, 'sesji'],
    [13, 'sesji'],
    [14, 'sesji'],
    [22, 'sesje'],
    [112, 'sesji'],
    [0, 'sesji'],
    [23, 'sesje'],
    [24, 'sesje'],
    [15, 'sesji'],
  ])('%i → %s', (count, expected) => {
    expect(pluralSession(count)).toBe(expected);
  });
});

describe('pl-PL date labels', () => {
  // Local calendar dates. In 2026: 7 Dec is a Monday, 8 Dec a Tuesday, 13 Dec a Sunday.
  it('formats column headers as „pon 8”', () => {
    expect(formatWeekdayHeader(new Date(2026, 11, 7))).toBe('pon 7');
    expect(formatWeekdayHeader(new Date(2026, 11, 8))).toBe('wt 8');
    expect(formatWeekdayHeader(new Date(2026, 11, 13))).toBe('niedz 13');
  });

  it('formats day labels', () => {
    expect(formatDayLabel(new Date(2026, 11, 14))).toBe('poniedziałek, 14 grudnia');
    expect(formatDayLabel(new Date(2026, 11, 8))).toBe('wtorek, 8 grudnia');
  });

  it('formats month labels with a capital letter', () => {
    expect(formatMonthLabel(new Date(2026, 11, 1))).toBe('Grudzień 2026');
    expect(formatMonthLabel(new Date(2027, 0, 31))).toBe('Styczeń 2027');
  });

  it('formats week ranges within one month', () => {
    expect(formatRangeLabel(new Date(2026, 11, 8), new Date(2026, 11, 14))).toBe(
      '8–14 grudnia 2026',
    );
  });

  it('formats week ranges across months and years', () => {
    expect(formatRangeLabel(new Date(2026, 10, 30), new Date(2026, 11, 6))).toBe(
      '30 listopada – 6 grudnia 2026',
    );
    expect(formatRangeLabel(new Date(2026, 11, 28), new Date(2027, 0, 3))).toBe(
      '28 grudnia 2026 – 3 stycznia 2027',
    );
  });
});

describe('color helpers', () => {
  it('computes luminance from the §4 weights', () => {
    expect(luminance('#ffffff')).toBeCloseTo(255);
    expect(luminance('#000000')).toBe(0);
  });

  it('uses white text on indigo and dark text on the other palette colors', () => {
    expect(PROJECT_COLORS.filter((c) => colorOn(c) === '#ffffff')).toEqual(['#4f46e5']);
  });

  it('rejects anything but #rrggbb', () => {
    expect(() => luminance('red')).toThrow('Invalid hex color');
    expect(() => colorOn('#fff')).toThrow('Invalid hex color');
  });
});
