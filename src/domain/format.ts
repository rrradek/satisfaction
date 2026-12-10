// Pure formatting helpers: clock and duration labels, Polish plurals,
// pl-PL date labels and the color-on rule. No React, no DOM, no clock reads.

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MS_PER_SECOND = 1000;

function pad2(value: number): string {
  return value.toString().padStart(2, '0');
}

/**
 * Formats a whole number of seconds as `mm:ss`, or `h:mm:ss` from one hour on.
 * Fractions are truncated and negative values clamp to 0.
 */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.trunc(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / SECONDS_PER_MINUTE);
  const rest = seconds % SECONDS_PER_MINUTE;
  if (hours > 0) {
    return `${hours}:${pad2(minutes)}:${pad2(rest)}`;
  }
  return `${pad2(minutes)}:${pad2(rest)}`;
}

/**
 * Formats remaining time in milliseconds for a countdown: seconds are rounded up,
 * so the display reaches `0:00` only when the time is really over (§7, §9).
 */
export function formatCountdown(remainingMs: number): string {
  return formatClock(Math.ceil(Math.max(0, remainingMs) / MS_PER_SECOND));
}

/** Formats a timestamp (ms epoch) as local `HH:MM`. */
export function formatTimeOfDay(epochMs: number): string {
  const date = new Date(epochMs);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/**
 * Formats work time for labels (§14.1): rounded to full minutes, minimum „1 min”.
 * Examples: 0 s → „1 min”, 33 min → „33 min”, 65 min → „1 h 05 min”.
 */
export function formatWorkDuration(totalSeconds: number): string {
  const minutes = Math.max(1, Math.round(totalSeconds / SECONDS_PER_MINUTE));
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const restMinutes = minutes % MINUTES_PER_HOUR;
  if (hours > 0) {
    return `${hours} h ${pad2(restMinutes)} min`;
  }
  return `${restMinutes} min`;
}

/**
 * Polish plural of „sesja” (§13): 1 → sesja; 2–4 → sesje (except 12–14);
 * everything else → sesji. Returns only the noun, the caller adds the number.
 */
export function pluralSession(count: number): 'sesja' | 'sesje' | 'sesji' {
  if (count === 1) {
    return 'sesja';
  }
  const lastDigit = count % 10;
  const lastTwoDigits = count % 100;
  const isTeens = lastTwoDigits >= 12 && lastTwoDigits <= 14;
  if (lastDigit >= 2 && lastDigit <= 4 && !isTeens) {
    return 'sesje';
  }
  return 'sesji';
}

const WEEKDAYS_SHORT = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'niedz'] as const;
const WEEKDAYS_LONG = [
  'poniedziałek',
  'wtorek',
  'środa',
  'czwartek',
  'piątek',
  'sobota',
  'niedziela',
] as const;
const MONTHS_NOMINATIVE = [
  'styczeń',
  'luty',
  'marzec',
  'kwiecień',
  'maj',
  'czerwiec',
  'lipiec',
  'sierpień',
  'wrzesień',
  'październik',
  'listopad',
  'grudzień',
] as const;
const MONTHS_GENITIVE = [
  'stycznia',
  'lutego',
  'marca',
  'kwietnia',
  'maja',
  'czerwca',
  'lipca',
  'sierpnia',
  'września',
  'października',
  'listopada',
  'grudnia',
] as const;

/** Monday-first index: Monday 0 … Sunday 6. */
function mondayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/** Column header of the week view: „pon 8”. */
export function formatWeekdayHeader(date: Date): string {
  return `${WEEKDAYS_SHORT[mondayIndex(date)]} ${date.getDate()}`;
}

/** Day label from the day view and the „Dziś” context: „poniedziałek, 8 grudnia”. */
export function formatDayLabel(date: Date): string {
  return `${WEEKDAYS_LONG[mondayIndex(date)]}, ${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]}`;
}

/** Month label of the month view: „Grudzień 2026”. */
export function formatMonthLabel(date: Date): string {
  const name = MONTHS_NOMINATIVE[date.getMonth()];
  const capitalized = name.charAt(0).toUpperCase() + name.slice(1);
  return `${capitalized} ${date.getFullYear()}`;
}

/**
 * Range label of the week view (§15.1). Same month: „8–14 grudnia 2026”.
 * Across months or years the two ends are written out in full, separated by
 * an en dash with spaces, e.g. „28 listopada – 4 grudnia 2026”.
 * `from` and `to` are the first and last day of the range.
 */
export function formatRangeLabel(from: Date, to: Date): string {
  const sameMonth = from.getMonth() === to.getMonth() && from.getFullYear() === to.getFullYear();
  if (sameMonth) {
    return `${from.getDate()}–${to.getDate()} ${MONTHS_GENITIVE[to.getMonth()]} ${to.getFullYear()}`;
  }
  const sameYear = from.getFullYear() === to.getFullYear();
  const start = `${from.getDate()} ${MONTHS_GENITIVE[from.getMonth()]}${sameYear ? '' : ` ${from.getFullYear()}`}`;
  const end = `${to.getDate()} ${MONTHS_GENITIVE[to.getMonth()]} ${to.getFullYear()}`;
  return `${start} – ${end}`;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

const HEX_COLOR = /^#([0-9a-f]{6})$/i;

/** Parses `#rrggbb`. Throws on anything else, because palette colors are fixed. */
export function parseHexColor(hex: string): Rgb {
  const match = HEX_COLOR.exec(hex);
  if (!match) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  const value = parseInt(match[1], 16);
  return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff };
}

/** Perceived brightness 0–255 as in §4: (r·299 + g·587 + b·114) / 1000. */
export function luminance(hex: string): number {
  const { r, g, b } = parseHexColor(hex);
  return (r * 299 + g * 587 + b * 114) / 1000;
}

/**
 * Color for text and controls drawn on a project color (§4, „kolor-on”):
 * dark `#1d1d1f` on bright colors (luminance > 165), white otherwise.
 */
export function colorOn(hex: string): '#1d1d1f' | '#ffffff' {
  return luminance(hex) > 165 ? '#1d1d1f' : '#ffffff';
}
