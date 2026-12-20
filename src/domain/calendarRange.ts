// Date ranges of the calendar views and their labels (spec §15.1, §15.3).
import type { CalView } from './state';
import { formatDayLabel, formatMonthLabel, formatRangeLabel } from './format';

/** A range of whole local days: `from` is the first day at 00:00, `to` the last day at 00:00. */
export interface DayRange {
  from: Date;
  to: Date;
}

const DAYS_PER_WEEK = 7;

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Monday of the week containing `date`. */
export function startOfWeek(date: Date): Date {
  return addDays(date, -((date.getDay() + 6) % DAYS_PER_WEEK));
}

/** The days shown by a view around `anchor`: a day, Monday–Sunday, or the month padded to whole weeks (4–6). */
export function viewRange(view: CalView, anchor: Date): DayRange {
  const day = startOfDay(anchor);
  if (view === 'day') return { from: day, to: day };
  if (view === 'week') {
    const from = startOfWeek(day);
    return { from, to: addDays(from, DAYS_PER_WEEK - 1) };
  }
  const first = new Date(day.getFullYear(), day.getMonth(), 1);
  const last = new Date(day.getFullYear(), day.getMonth() + 1, 0);
  return { from: startOfWeek(first), to: addDays(startOfWeek(last), DAYS_PER_WEEK - 1) };
}

/** Moves the anchor one period back (`-1`) or forward (`1`). A month keeps the day as far as it fits. */
export function shiftAnchor(view: CalView, anchor: Date, direction: -1 | 1): Date {
  const day = startOfDay(anchor);
  if (view === 'day') return addDays(day, direction);
  if (view === 'week') return addDays(day, direction * DAYS_PER_WEEK);
  const target = new Date(day.getFullYear(), day.getMonth() + direction, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(day.getDate(), lastDay));
}

/** Label of the range: „poniedziałek, 8 grudnia”, „8–14 grudnia 2026”, „Grudzień 2026”. */
export function rangeLabel(view: CalView, anchor: Date): string {
  if (view === 'day') return formatDayLabel(anchor);
  if (view === 'month') return formatMonthLabel(anchor);
  const week = viewRange('week', anchor);
  return formatRangeLabel(week.from, week.to);
}
