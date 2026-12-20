// Dev-only generator of many history entries for performance measurement (spec §22 no. 11).
import type { Entry } from '../domain/entry';

const MINUTE_MS = 60_000;

export interface SeedProject {
  id: string;
  name: string;
  color: string;
}

/**
 * Builds `count` non-overlapping entries ending at `endTime`, going back in time: per day up to
 * eight 25-minute focus sessions, each followed by a 5-minute break. Deterministic.
 */
export function generateEntries(
  count: number,
  endTime: number,
  projects: readonly SeedProject[],
): Entry[] {
  const entries: Entry[] = [];
  const dayStart = new Date(endTime);
  dayStart.setHours(0, 0, 0, 0);
  for (let day = 0; entries.length < count; day++) {
    const base = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate() - day, 9).getTime();
    for (let slot = 0; slot < 8 && entries.length < count; slot++) {
      const start = base + slot * 30 * MINUTE_MS;
      const end = start + 25 * MINUTE_MS;
      if (end > endTime) continue;
      const project = projects[(day + slot) % projects.length];
      entries.push(makeEntry(`seed-${day}-${slot}`, 'focus', start, end, project));
      if (entries.length < count) {
        entries.push(makeEntry(`seed-${day}-${slot}-b`, 'break', end, end + 5 * MINUTE_MS, null));
      }
    }
  }
  return entries;
}

function makeEntry(id: string, kind: Entry['kind'], start: number, end: number, project: SeedProject | null): Entry {
  return {
    id,
    kind,
    start,
    end,
    pausedMs: 0,
    projectId: project?.id ?? null,
    projectName: project?.name ?? '',
    projectColor: project?.color ?? '',
    intent: '',
    source: 'manual',
    createdAt: start,
    updatedAt: start,
  };
}
