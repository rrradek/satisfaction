import { MAX_ENTRY_MS, type Entry } from './entry';
import { createDefaultState, MAX_PROJECTS, type AppState, type Project } from './state';

export const BACKUP_APP = 'satisfaction';
export const BACKUP_VERSION = 1;

export const INVALID_BACKUP_TEXT = 'To nie jest poprawny plik kopii Satisfaction';
export const NOT_IDLE_TEXT = 'Zakończ sesję lub przerwę przed importem';
export const IMPORT_FAILED_TEXT = 'Import nie powiódł się, dane bez zmian';

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: typeof BACKUP_VERSION;
  exportedAt: number;
  state: AppState;
  entries: Entry[];
}

type Rec = Record<string, unknown>;

function isRec(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isStr(v: unknown): v is string {
  return typeof v === 'string';
}

function isEntry(v: unknown): v is Entry {
  if (!isRec(v)) return false;
  if (!isStr(v.id) || v.id === '') return false;
  if (v.kind !== 'focus' && v.kind !== 'break') return false;
  if (!isNum(v.start) || !isNum(v.end) || v.end <= v.start || v.end - v.start > MAX_ENTRY_MS) return false;
  if (!isNum(v.pausedMs) || v.pausedMs < 0 || v.pausedMs > v.end - v.start) return false;
  if (v.projectId !== null && !isStr(v.projectId)) return false;
  if (!isStr(v.projectName) || !isStr(v.projectColor) || !isStr(v.intent)) return false;
  if (v.source !== 'timer' && v.source !== 'manual') return false;
  return isNum(v.createdAt) && isNum(v.updatedAt);
}

function isProject(v: unknown): v is Project {
  return isRec(v) && isStr(v.id) && isStr(v.name) && isStr(v.color);
}

/** Strict check of the state: every field of §18 must be present with the right type. */
function parseState(raw: unknown): AppState | null {
  if (!isRec(raw)) return null;
  const base = createDefaultState();
  for (const key of Object.keys(base) as (keyof AppState)[]) {
    if (key === 'projects') continue;
    const value = raw[key];
    const def = base[key];
    if (def === null) {
      if (value !== null && !isNum(value) && !isStr(value)) return null;
    } else if (typeof value !== typeof def || (typeof value === 'number' && !isNum(value))) {
      return null;
    }
  }
  const { projects } = raw;
  if (!Array.isArray(projects) || projects.length === 0 || projects.length > MAX_PROJECTS) return null;
  if (!projects.every(isProject)) return null;
  if (!['idle', 'run', 'done', 'break'].includes(raw.phase as string)) return null;
  if (!['day', 'week', 'month'].includes(raw.calView as string)) return null;
  const state = { ...base, ...raw } as unknown as AppState;
  state.projects = projects.map((p) => ({ id: p.id, name: p.name, color: p.color }));
  if (!state.projects.some((p) => p.id === state.pid)) return null;
  return state;
}

/** State to restore: phase forced to `idle` with no leftover session data (§16). */
export function idleState(state: AppState): AppState {
  return {
    ...state,
    phase: 'idle',
    runStart: null,
    runEnd: null,
    paused: null,
    pausedTotal: 0,
    doneAt: null,
    doneEntryId: null,
    brkStart: null,
    brkLen: 0,
    brkRang: false,
  };
}

export function buildBackup(state: AppState, entries: Entry[], now: number): BackupFile {
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now, state, entries };
}

/** Parses and validates backup JSON text; null when it is not a valid backup. */
export function parseBackup(text: string): BackupFile | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRec(raw) || raw.app !== BACKUP_APP || raw.version !== BACKUP_VERSION) return null;
  if (!isNum(raw.exportedAt) || !Array.isArray(raw.entries)) return null;
  const state = parseState(raw.state);
  if (state === null) return null;
  const ids = new Set<string>();
  for (const entry of raw.entries) {
    if (!isEntry(entry) || ids.has(entry.id)) return null;
    ids.add(entry.id);
  }
  const entries = raw.entries as Entry[];
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: raw.exportedAt, state, entries };
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** `satisfaction-kopia-RRRR-MM-DD.json` for the local date of `now`. */
export function backupFileName(now: number): string {
  const d = new Date(now);
  return `satisfaction-kopia-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

/** DD.MM.RRRR of the local date. */
export function formatBackupDate(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function importConfirmText(currentCount: number, backup: BackupFile): string {
  return `Import zastąpi wszystkie obecne dane (${currentCount} wpisów) kopią z ${formatBackupDate(backup.exportedAt)} (${backup.entries.length} wpisów).`;
}
