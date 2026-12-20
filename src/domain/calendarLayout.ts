// Layout of history entries as blocks of the day/week grid (spec §15.2). Pure: no React, no DOM.
import { resolveEntryDisplay, workedSecondsInRange, type ProjectRef } from './aggregate';
import { addDays } from './calendarRange';
import type { Entry } from './entry';
import type { AppState } from './state';
import { MAX_BREAK_MS, breakEnd, projectedEnd } from './timerMachine';

export const HOUR_PX_WEEK = 48;
export const HOUR_PX_DAY = 64;
/** Minimum height of a session block. */
export const MIN_SESSION_PX = 18;
/** Minimum height of a break block (so it stays visible). */
export const MIN_BREAK_PX = 2;
/** Gap between neighbouring blocks. */
export const BLOCK_GAP_PX = 2;
/** Below this column width the work time and the break length are hidden. */
export const NARROW_COLUMN_PX = 100;
/** Below this block height a break has no text. */
export const MIN_TEXT_PX = 18;

const MS_PER_HOUR = 3_600_000;
const LINE_PX = 16;
const BLOCK_PADDING_PX = 4;
const SESSION_LINES = 3;
/** Height from which the corner duration of a session fits next to the text. */
const DURATION_MIN_HEIGHT_PX = 34;

export interface Block {
  entry: Entry;
  /** The part of the entry inside this day, ms epoch. */
  from: number;
  to: number;
  top: number;
  height: number;
  /** Resolved project name and color (snapshot for deleted projects); empty for breaks. */
  name: string;
  color: string;
  /** Worked seconds inside this day (sessions) or the length (breaks). */
  seconds: number;
}

export interface DayColumn {
  day: Date;
  blocks: Block[];
}

export function hourPx(view: 'day' | 'week'): number {
  return view === 'day' ? HOUR_PX_DAY : HOUR_PX_WEEK;
}

/** Block geometry for [from, to) of a day starting at `dayStart`. The gap is cut from the bottom. */
export function blockGeometry(
  kind: Entry['kind'],
  from: number,
  to: number,
  dayStart: number,
  pxPerHour: number,
): { top: number; height: number } {
  const top = ((from - dayStart) / MS_PER_HOUR) * pxPerHour;
  const real = ((to - from) / MS_PER_HOUR) * pxPerHour - BLOCK_GAP_PX;
  const height = Math.max(kind === 'focus' ? MIN_SESSION_PX : MIN_BREAK_PX, real);
  return { top, height };
}

/** Blocks of one day; an entry crossing midnight is cut at the day boundary. */
export function layoutDay(
  entries: readonly Entry[],
  day: Date,
  pxPerHour: number,
  projects: readonly ProjectRef[],
): Block[] {
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const dayEnd = addDays(day, 1).getTime();
  return entries
    .filter((e) => e.start < dayEnd && e.end > dayStart)
    .sort((a, b) => a.start - b.start)
    .map((entry) => {
      const from = Math.max(entry.start, dayStart);
      const to = Math.min(entry.end, dayEnd);
      const { top, height } = blockGeometry(entry.kind, from, to, dayStart, pxPerHour);
      const display = resolveEntryDisplay(entry, projects);
      const isFocus = entry.kind === 'focus';
      return {
        entry,
        from,
        to,
        top,
        height,
        name: isFocus ? display.name : '',
        color: isFocus ? display.color : '',
        seconds: isFocus ? workedSecondsInRange(entry, from, to) : (to - from) / 1000,
      };
    });
}

/** Columns for consecutive days from `first`. */
export function layoutDays(
  entries: readonly Entry[],
  first: Date,
  dayCount: number,
  pxPerHour: number,
  projects: readonly ProjectRef[],
): DayColumn[] {
  return Array.from({ length: dayCount }, (_, i) => {
    const day = addDays(first, i);
    return { day, blocks: layoutDay(entries, day, pxPerHour, projects) };
  });
}

/** How much of a block is shown, from its height and the column width. */
export interface BlockVisibility {
  /** Number of text lines that fit (sessions: time, intent, project; breaks: 0 or 1). */
  lines: number;
  /** Duration in the corner (sessions) or the length next to „Przerwa” (breaks). */
  duration: boolean;
}

export function blockVisibility(
  kind: Entry['kind'],
  height: number,
  columnWidth: number,
): BlockVisibility {
  const wide = columnWidth >= NARROW_COLUMN_PX;
  if (kind === 'break') {
    const text = height >= MIN_TEXT_PX;
    return { lines: text ? 1 : 0, duration: text && wide };
  }
  const lines = Math.min(
    SESSION_LINES,
    Math.max(1, Math.floor((height - BLOCK_PADDING_PX) / LINE_PX)),
  );
  return { lines, duration: wide && height >= DURATION_MIN_HEIGHT_PX };
}

/** Id of the synthetic entry that stands for the running session or break. */
export const LIVE_ENTRY_ID = 'live';
/** Default scroll target (hours) with no entries and outside today (spec §15.2). */
export const DEFAULT_SCROLL_HOUR = 7;
const LOOKBACK_MS = 2 * MS_PER_HOUR;

/** The running session or break: the solid part up to now and the striped part up to the expected end. */
export interface LiveSpan {
  /** Synthetic entry covering [start, now]; never stored. */
  entry: Entry;
  /** Expected end after `entry.end`, or null when there is no striped part. */
  expectedEnd: number | null;
}

/** Running session (spec §9) or break (§12) as a live span; null in `idle` and `done`. */
export function liveSpan(state: AppState, now: number): LiveSpan | null {
  if (state.phase === 'run' && state.runStart !== null && state.runEnd !== null) {
    const project = state.projects.find((p) => p.id === state.pid) ?? state.projects[0];
    const end = Math.max(state.runStart + 1, now);
    const paused = state.paused === null ? 0 : Math.max(0, now - state.paused);
    const expected = projectedEnd(state, now);
    return {
      entry: {
        id: LIVE_ENTRY_ID,
        kind: 'focus',
        start: state.runStart,
        end,
        pausedMs: state.pausedTotal + paused,
        projectId: project.id,
        projectName: project.name,
        projectColor: project.color,
        intent: state.intent,
        source: 'timer',
        createdAt: state.runStart,
        updatedAt: now,
      },
      expectedEnd: expected !== null && expected > end ? expected : null,
    };
  }
  const planEnd = breakEnd(state);
  if (planEnd !== null && state.brkStart !== null) {
    const end = Math.max(state.brkStart + 1, Math.min(now, state.brkStart + MAX_BREAK_MS));
    return {
      entry: {
        id: LIVE_ENTRY_ID,
        kind: 'break',
        start: state.brkStart,
        end,
        pausedMs: 0,
        projectId: null,
        projectName: '',
        projectColor: '',
        intent: '',
        source: 'timer',
        createdAt: state.brkStart,
        updatedAt: now,
      },
      expectedEnd: planEnd > end ? planEnd : null,
    };
  }
  return null;
}

/** Geometry of the striped part of a live span inside `day`; null if it does not reach the day. */
export function stripeGeometry(
  span: LiveSpan,
  day: Date,
  pxPerHour: number,
): { top: number; height: number } | null {
  if (span.expectedEnd === null) return null;
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const dayEnd = addDays(day, 1).getTime();
  const from = Math.max(span.entry.end, dayStart);
  const to = Math.min(span.expectedEnd, dayEnd);
  if (to <= from) return null;
  const top = ((from - dayStart) / MS_PER_HOUR) * pxPerHour;
  return { top, height: Math.max(MIN_BREAK_PX, ((to - from) / MS_PER_HOUR) * pxPerHour) };
}

/** Vertical position of `now` in the day starting at `dayStart`. */
export function nowTop(now: number, dayStart: number, pxPerHour: number): number {
  return ((now - dayStart) / MS_PER_HOUR) * pxPerHour;
}

/**
 * Initial vertical scroll in px from the top of the grid (spec §15.2): the earlier of "now − 2 h"
 * (when today is shown) and the first entry of the range; 07:00 with neither.
 */
export function initialScrollTop(
  columns: readonly DayColumn[],
  todayStart: number,
  now: number,
  pxPerHour: number,
): number {
  const tops = columns.flatMap((c) => c.blocks.map((b) => b.top));
  if (columns.some((c) => c.day.getTime() === todayStart)) {
    tops.push(nowTop(now - LOOKBACK_MS, todayStart, pxPerHour));
  }
  if (tops.length === 0) return DEFAULT_SCROLL_HOUR * pxPerHour;
  return Math.max(0, Math.min(...tops));
}
