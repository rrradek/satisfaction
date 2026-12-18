import { reduceIdle, type IdleAction } from './idle';
import { isProjectAction, reduceProjects, type ProjectAction } from './projects';

export interface Project {
  id: string;
  name: string;
  color: string;
}

export type Phase = 'idle' | 'run' | 'done' | 'break';
export type CalView = 'day' | 'week' | 'month';

/** Persisted app state, spec §18. */
export interface AppState {
  projects: Project[];
  pid: string;
  dur: number;
  endLock: number | null;
  phase: Phase;
  intent: string;
  runStart: number | null;
  runEnd: number | null;
  paused: number | null;
  pausedTotal: number;
  planned: number;
  doneAt: number | null;
  doneEntryId: string | null;
  brkStart: number | null;
  brkLen: number;
  brkRang: boolean;
  remEvery: number;
  remN: number;
  calView: CalView;
}

export const MAX_PROJECTS = 7;

export type Action = { type: 'patch'; patch: Partial<AppState> } | IdleAction | ProjectAction;

export function createDefaultState(): AppState {
  return {
    projects: [
      { id: 'focus-doubler', name: 'Focus Doubler', color: '#4f46e5' },
      { id: 'youtube', name: 'Kanał YouTube', color: '#f2801f' },
    ],
    pid: 'focus-doubler',
    dur: 2700,
    endLock: null,
    phase: 'idle',
    intent: '',
    runStart: null,
    runEnd: null,
    paused: null,
    pausedTotal: 0,
    planned: 2700,
    doneAt: null,
    doneEntryId: null,
    brkStart: null,
    brkLen: 0,
    brkRang: false,
    remEvery: 10,
    remN: 0,
    calView: 'week',
  };
}

/** Pure reducer: `(state, action, now) → state`. */
export function reduce(state: AppState, action: Action, now: number): AppState {
  if (action.type === 'patch') return { ...state, ...action.patch };
  if (isProjectAction(action)) return reduceProjects(state, action);
  return reduceIdle(state, action, now);
}
