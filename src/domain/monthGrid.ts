// Month grid cells: per-day totals and project color segments (spec §15.3). Pure.
import { resolveEntryDisplay, workedSecondsInRange, type ProjectRef } from './aggregate';
import type { Entry } from './entry';
import { addDays, startOfDay, type DayRange } from './calendarRange';

export interface DaySegment {
  key: string;
  color: string;
  seconds: number;
  /** Share of the day's focus time in percent (0–100). */
  percent: number;
}

export interface MonthCell {
  /** Local midnight of the day (ms epoch). */
  start: number;
  date: Date;
  inMonth: boolean;
  isToday: boolean;
  /** Worked focus seconds of the day; 0 means an empty cell. */
  seconds: number;
  segments: DaySegment[];
}

/** Index of the last day starting at or before `time` (binary search); -1 if before the first day. */
function lastIndexAtOrBefore(starts: readonly number[], time: number): number {
  let low = 0;
  let high = starts.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (starts[mid] <= time) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}

/**
 * Builds one cell per day of `range`. Each focus entry is split across the days it touches
 * (so an entry across midnight counts in both), using the same proportional split as `aggregate`.
 * Cost is O(entries + days): an entry is visited only on the days it overlaps.
 */
export function buildMonthCells(
  entries: readonly Entry[],
  range: DayRange,
  anchor: Date,
  projects: readonly ProjectRef[],
  todayStart: number,
): MonthCell[] {
  const days: Date[] = [];
  for (let day = range.from; day <= range.to; day = addDays(day, 1)) days.push(day);
  const starts = days.map((day) => day.getTime());
  const ends = days.map((day) => addDays(day, 1).getTime());
  const perDay: Map<string, { color: string; seconds: number }>[] = days.map(() => new Map());

  for (const entry of entries) {
    if (entry.kind !== 'focus') continue;
    const display = resolveEntryDisplay(entry, projects);
    const key = display.deleted ? `deleted:${entry.projectId ?? ''}` : (entry.projectId ?? '');
    const first = lastIndexAtOrBefore(starts, startOfDay(new Date(entry.start)).getTime());
    for (let i = Math.max(0, first); i < days.length && starts[i] < entry.end; i++) {
      const seconds = workedSecondsInRange(entry, starts[i], ends[i]);
      if (seconds <= 0) continue;
      const group = perDay[i].get(key);
      if (group) group.seconds += seconds;
      else perDay[i].set(key, { color: display.color, seconds });
    }
  }

  return days.map((date, i) => {
    const groups = [...perDay[i].entries()].sort((a, b) => b[1].seconds - a[1].seconds);
    const seconds = groups.reduce((sum, [, group]) => sum + group.seconds, 0);
    return {
      start: starts[i],
      date,
      inMonth: date.getMonth() === anchor.getMonth() && date.getFullYear() === anchor.getFullYear(),
      isToday: starts[i] === todayStart,
      seconds,
      segments: groups.map(([key, group]) => ({
        key,
        color: group.color,
        seconds: group.seconds,
        percent: (group.seconds / seconds) * 100,
      })),
    };
  });
}
