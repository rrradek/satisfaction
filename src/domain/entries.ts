// Manual entry building, validation and overlap checks (spec §15.4).
// Pure: time enters as `now`, no clock reads.
import { MAX_ENTRY_MS, type Entry, type EntryKind } from './entry';
import { formatTimeOfDay } from './format';
import type { AppState, Project } from './state';

const MS_PER_MINUTE = 60_000;
const FIVE_MIN_MS = 5 * MS_PER_MINUTE;
const DEFAULT_LENGTH_MS = 25 * MS_PER_MINUTE;

export const ERR_END_BEFORE_START = 'Koniec musi być po starcie';
export const ERR_IN_FUTURE = 'Wpis nie może kończyć się w przyszłości';
export const ERR_TOO_LONG = 'Maksymalnie 12 godzin';

/** Form fields of the entry dialog; `date` is `YYYY-MM-DD`, times are `HH:MM`. */
export interface EntryFields {
  kind: EntryKind;
  projectId: string | null;
  intent: string;
  date: string;
  start: string;
  end: string;
}

export interface TimeRange {
  start: number;
  end: number;
}

function pad2(value: number): string {
  return value.toString().padStart(2, '0');
}

/** Formats a local calendar date as `YYYY-MM-DD`. */
export function formatDateField(epochMs: number): string {
  const d = new Date(epochMs);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function localMs(date: string, time: string, dayOffset: number): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const hours = Number(t[1]);
  const minutes = Number(t[2]);
  if (hours > 23 || minutes > 59) return null;
  return new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]) + dayOffset, hours, minutes).getTime();
}

/** Resolves date + start + end fields to timestamps; end earlier than start means the next day. */
export function resolveRange(fields: Pick<EntryFields, 'date' | 'start' | 'end'>): TimeRange | null {
  const start = localMs(fields.date, fields.start, 0);
  if (start === null) return null;
  let end = localMs(fields.date, fields.end, 0);
  if (end === null) return null;
  if (end < start) end = localMs(fields.date, fields.end, 1);
  if (end === null) return null;
  return { start, end };
}

/** Default dialog values for „+” (§15.4). `viewedDay` is any timestamp within the viewed day, or null for today. */
export function defaultEntryFields(
  viewedDay: number | null,
  now: number,
  selectedProjectId: string,
): EntryFields {
  const base = { kind: 'focus' as const, projectId: selectedProjectId, intent: '' };
  if (viewedDay === null || formatDateField(viewedDay) === formatDateField(now)) {
    const end = Math.floor(now / FIVE_MIN_MS) * FIVE_MIN_MS;
    const start = end - DEFAULT_LENGTH_MS;
    return {
      ...base,
      date: formatDateField(start),
      start: formatTimeOfDay(start),
      end: formatTimeOfDay(end),
    };
  }
  return { ...base, date: formatDateField(viewedDay), start: '09:00', end: '09:25' };
}

/** Dialog values for editing an existing entry (§15.4). */
export function entryToFields(entry: Entry): EntryFields {
  return {
    kind: entry.kind,
    projectId: entry.projectId,
    intent: entry.intent,
    date: formatDateField(entry.start),
    start: formatTimeOfDay(entry.start),
    end: formatTimeOfDay(entry.end),
  };
}

/**
 * Builds an entry from form fields. Returns null when date or times cannot be parsed.
 * Changing start or end resets `pausedMs` to 0; breaks have no project or intent.
 */
export function buildEntry(
  fields: EntryFields,
  projects: readonly Project[],
  now: number,
  id: string,
  existing?: Entry,
): Entry | null {
  const range = resolveRange(fields);
  if (!range) return null;
  const kind = existing ? existing.kind : fields.kind;
  // Timer entries have ms precision but the form only has HH:MM: keep the exact timestamp
  // when it falls in the same minute as the resolved value (same day and time).
  const sameMinute = (exact: number, resolved: number): boolean =>
    Math.floor(exact / MS_PER_MINUTE) * MS_PER_MINUTE === resolved;
  const startUnchanged = !!existing && sameMinute(existing.start, range.start);
  const endUnchanged = !!existing && sameMinute(existing.end, range.end);
  const start = startUnchanged ? existing.start : range.start;
  const end = endUnchanged ? existing.end : range.end;
  const rangeChanged = !existing || !startUnchanged || !endUnchanged;
  const pausedMs = kind === 'break' || rangeChanged ? 0 : existing.pausedMs;
  let projectId: string | null = null;
  let projectName = '';
  let projectColor = '';
  if (kind === 'focus') {
    const project = projects.find((p) => p.id === fields.projectId);
    if (project) {
      projectId = project.id;
      projectName = project.name;
      projectColor = project.color;
    } else if (existing && existing.projectId === fields.projectId) {
      // Deleted project: keep the snapshot.
      projectId = existing.projectId;
      projectName = existing.projectName;
      projectColor = existing.projectColor;
    } else {
      projectId = fields.projectId;
    }
  }
  return {
    id,
    kind,
    start,
    end,
    pausedMs,
    projectId,
    projectName,
    projectColor,
    intent: kind === 'focus' ? fields.intent.slice(0, 80) : '',
    source: existing ? existing.source : 'manual',
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
  };
}

/** Range of the running session or break, or of the finished-session screen (Q6); null in `idle`. */
export function liveRange(state: AppState, now: number): TimeRange | null {
  if ((state.phase === 'run' || state.phase === 'done') && state.runStart !== null) {
    return { start: state.runStart, end: now };
  }
  if (state.phase === 'break' && state.brkStart !== null) {
    return { start: state.brkStart, end: now };
  }
  return null;
}

function overlaps(a: TimeRange, b: TimeRange): boolean {
  return a.start < b.end && b.start < a.end;
}

function overlapMessage(range: TimeRange): string {
  return 'Wpis nachodzi na inny (' + formatTimeOfDay(range.start) + '–' + formatTimeOfDay(range.end) + ')';
}

export interface ValidationContext {
  entries: readonly Entry[];
  state: AppState;
  now: number;
}

/**
 * Validates a built entry in the spec order (§15.4). Returns the first error message or null.
 * The entry being edited (same id) never conflicts with itself, nor with the live range
 * that stands for it in `done`.
 */
export function validateEntry(entry: Entry, ctx: ValidationContext): string | null {
  if (entry.end <= entry.start) return ERR_END_BEFORE_START;
  if (entry.end > ctx.now) return ERR_IN_FUTURE;
  if (entry.end - entry.start > MAX_ENTRY_MS) return ERR_TOO_LONG;
  const others = ctx.entries
    .filter((other) => other.id !== entry.id)
    .sort((a, b) => a.start - b.start);
  const clash = others.find((other) => overlaps(entry, other));
  if (clash) return overlapMessage(clash);
  const live = liveRange(ctx.state, ctx.now);
  const isDoneEntry = ctx.state.phase === 'done' && ctx.state.doneEntryId === entry.id;
  if (live && !isDoneEntry && overlaps(entry, live)) return overlapMessage(live);
  return null;
}
