// Sums over history entries (spec §13, §14.1, §14.3). Pure: no React, no DOM, no clock reads.
import type { Entry } from './entry';

/** Project fields needed to resolve an entry's current name and color. */
export interface ProjectRef {
  id: string;
  name: string;
  color: string;
}

export interface EntryDisplay {
  name: string;
  color: string;
  /** True when the entry's project no longer exists and the snapshot is shown (§14.3). */
  deleted: boolean;
}

/** Current project name/color if the project exists, otherwise the entry's snapshot (§14.3). */
export function resolveEntryDisplay(entry: Entry, projects: readonly ProjectRef[]): EntryDisplay {
  const project = entry.projectId === null ? undefined : projects.find((p) => p.id === entry.projectId);
  if (project) return { name: project.name, color: project.color, deleted: false };
  return { name: entry.projectName, color: entry.projectColor, deleted: entry.projectId !== null };
}

/** Worked seconds of the entry that fall into [from, to): proportional split (§14.1). */
export function workedSecondsInRange(entry: Entry, from: number, to: number): number {
  const length = entry.end - entry.start;
  if (length <= 0) return 0;
  const overlap = Math.min(entry.end, to) - Math.max(entry.start, from);
  if (overlap <= 0) return 0;
  const worked = Math.max(0, length - entry.pausedMs) / 1000;
  return (worked * overlap) / length;
}

export interface ProjectTotal {
  /** Group key: the project id, or `deleted:<id>` for a deleted project. */
  key: string;
  projectId: string;
  name: string;
  color: string;
  deleted: boolean;
  seconds: number;
}

export interface Aggregate {
  /** Worked seconds of all focus entries in the range. */
  focusSeconds: number;
  /** Seconds of breaks in the range (their whole length, no pauses). */
  breakSeconds: number;
  /** Number of focus entries starting in the range. */
  sessions: number;
  byProject: ProjectTotal[];
}

/** Totals of entries in [from, to). Deleted projects form separate groups with their own name. */
export function aggregate(
  entries: readonly Entry[],
  from: number,
  to: number,
  projects: readonly ProjectRef[],
): Aggregate {
  const result: Aggregate = { focusSeconds: 0, breakSeconds: 0, sessions: 0, byProject: [] };
  const groups = new Map<string, ProjectTotal>();
  for (const entry of entries) {
    const seconds = workedSecondsInRange(entry, from, to);
    if (entry.kind === 'break') {
      result.breakSeconds += seconds;
      continue;
    }
    if (entry.start >= from && entry.start < to) result.sessions += 1;
    if (seconds <= 0) continue;
    result.focusSeconds += seconds;
    const display = resolveEntryDisplay(entry, projects);
    const projectId = entry.projectId ?? '';
    const key = display.deleted ? `deleted:${projectId}` : projectId;
    const group = groups.get(key);
    if (group) {
      group.seconds += seconds;
    } else {
      groups.set(key, { key, projectId, ...display, seconds });
    }
  }
  result.byProject = [...groups.values()].sort((a, b) => b.seconds - a.seconds);
  return result;
}

/** Local-day range [midnight, next midnight) containing `now`. */
export function localDayRange(now: number): { from: number; to: number } {
  const date = new Date(now);
  const from = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const to = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
  return { from, to };
}

export const MIN_DOTS = 8;

export interface TodayDots {
  /** Entries behind the lit dots, by start time. */
  sessions: Entry[];
  /** Number of dots shown: max(8, sessions) (§13). */
  total: number;
}

/** Focus entries starting today (local date) and the dot count (§13). */
export function todayDots(entries: readonly Entry[], now: number): TodayDots {
  const { from, to } = localDayRange(now);
  const sessions = entries
    .filter((e) => e.kind === 'focus' && e.start >= from && e.start < to)
    .sort((a, b) => a.start - b.start);
  return { sessions, total: Math.max(MIN_DOTS, sessions.length) };
}
