export type EntryKind = 'focus' | 'break';

export interface Entry {
  id: string;
  kind: EntryKind;
  /** ms epoch */
  start: number;
  /** ms epoch, end > start */
  end: number;
  /** pauses inside [start, end]; 0 for breaks and manual entries */
  pausedMs: number;
  /** null for breaks */
  projectId: string | null;
  /** snapshot, '' for breaks */
  projectName: string;
  /** snapshot, '' for breaks */
  projectColor: string;
  /** may be empty, max 80 chars */
  intent: string;
  source: 'timer' | 'manual';
  createdAt: number;
  updatedAt: number;
}

/** Maximum entry length (spec §14.1); also the look-back margin for range queries. */
export const MAX_ENTRY_MS = 12 * 60 * 60 * 1000;

/** Worked time of an entry in seconds: end − start − pausedMs (spec §14.1). */
export function workedSeconds(entry: Pick<Entry, 'start' | 'end' | 'pausedMs'>): number {
  return Math.max(0, (entry.end - entry.start - entry.pausedMs) / 1000);
}
