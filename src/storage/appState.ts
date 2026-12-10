import { createDefaultState, MAX_PROJECTS, type AppState, type Project } from '../domain/state';

export const STATE_KEY = 'satisfaction.state.v1';

type Rec = Record<string, unknown>;

function isRec(v: unknown): v is Rec {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isProject(v: unknown): v is Project {
  return (
    isRec(v) && typeof v.id === 'string' && typeof v.name === 'string' && typeof v.color === 'string'
  );
}

/** Merges parsed JSON over defaults, keeping only fields whose type matches the default. */
export function sanitizeState(raw: unknown): AppState {
  const base = createDefaultState();
  if (!isRec(raw)) return base;
  const out: Rec = { ...base };
  for (const key of Object.keys(base) as (keyof AppState)[]) {
    if (key === 'projects') continue;
    const value = raw[key];
    const def = base[key];
    if (def === null) {
      if (value === null || typeof value === 'number' || typeof value === 'string') out[key] = value;
    } else if (typeof value === typeof def) {
      if (typeof value !== 'number' || Number.isFinite(value)) out[key] = value;
    }
  }
  if (Array.isArray(raw.projects)) {
    const projects = raw.projects.filter(isProject).slice(0, MAX_PROJECTS);
    if (projects.length > 0) out.projects = projects.map((p) => ({ id: p.id, name: p.name, color: p.color }));
  }
  const state = out as unknown as AppState;
  if (!state.projects.some((p) => p.id === state.pid)) state.pid = state.projects[0].id;
  if (!['idle', 'run', 'done', 'break'].includes(state.phase)) state.phase = 'idle';
  if (!['day', 'week', 'month'].includes(state.calView)) state.calView = 'week';
  return state;
}

function safeLocalStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function loadState(storage: Storage | undefined = safeLocalStorage()): AppState {
  try {
    const text = storage?.getItem(STATE_KEY);
    if (text == null) return createDefaultState();
    return sanitizeState(JSON.parse(text));
  } catch {
    return createDefaultState();
  }
}

export function saveState(state: AppState, storage: Storage | undefined = safeLocalStorage()): boolean {
  try {
    if (!storage) return false;
    storage.setItem(STATE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
