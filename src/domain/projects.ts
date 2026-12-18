// Project rules (spec §8): max 7, unique colors, first free color, name required,
// selection after delete. Pure functions of `(state, action)`; no React, no clock.
import { MAX_PROJECTS, type AppState, type Project } from './state';

export const PROJECT_NAME_MAX_LENGTH = 28;

/** The 8 project colors in menu order (same values as `--project-*` in tokens.css). */
export const PROJECT_COLORS: readonly string[] = [
  '#4f46e5',
  '#22b35e',
  '#f2801f',
  '#e5484d',
  '#8b5cf6',
  '#e3b500',
  '#12a5b5',
  '#e0489a',
];

export type ProjectAction =
  | { type: 'selectProject'; id: string }
  | { type: 'saveProject'; id: string; name: string; color: string }
  | { type: 'deleteProject'; id: string };

export function isProjectAction(action: { type: string }): action is ProjectAction {
  return (
    action.type === 'selectProject' || action.type === 'saveProject' || action.type === 'deleteProject'
  );
}

export function canAddProject(projects: readonly Project[]): boolean {
  return projects.length < MAX_PROJECTS;
}

/** „Usuń” is offered only when there is more than one project. */
export function canDeleteProject(projects: readonly Project[]): boolean {
  return projects.length > 1;
}

/** Colors used by projects other than `exceptId` (greyed out in the form). */
export function takenColors(projects: readonly Project[], exceptId?: string): Set<string> {
  return new Set(projects.filter((p) => p.id !== exceptId).map((p) => p.color));
}

/** First palette color not used by any project, or `undefined` when all are taken. */
export function firstFreeColor(projects: readonly Project[]): string | undefined {
  const taken = takenColors(projects);
  return PROJECT_COLORS.find((c) => !taken.has(c));
}

export function normalizeProjectName(name: string): string {
  return name.trim().slice(0, PROJECT_NAME_MAX_LENGTH);
}

export function isProjectNameValid(name: string): boolean {
  return normalizeProjectName(name) !== '';
}

/** Applies a project action; invalid or rule-breaking actions return the same state. */
export function reduceProjects(state: AppState, action: ProjectAction): AppState {
  const { projects } = state;
  switch (action.type) {
    case 'selectProject':
      return projects.some((p) => p.id === action.id) ? { ...state, pid: action.id } : state;
    case 'saveProject': {
      const name = normalizeProjectName(action.name);
      if (name === '') return state;
      if (!PROJECT_COLORS.includes(action.color)) return state;
      if (takenColors(projects, action.id).has(action.color)) return state;
      if (projects.some((p) => p.id === action.id)) {
        return {
          ...state,
          projects: projects.map((p) => (p.id === action.id ? { ...p, name, color: action.color } : p)),
        };
      }
      if (!canAddProject(projects)) return state;
      return { ...state, projects: [...projects, { id: action.id, name, color: action.color }], pid: action.id };
    }
    case 'deleteProject': {
      if (!canDeleteProject(projects) || !projects.some((p) => p.id === action.id)) return state;
      const rest = projects.filter((p) => p.id !== action.id);
      const first = rest[0];
      const pid = state.pid === action.id && first !== undefined ? first.id : state.pid;
      return { ...state, projects: rest, pid };
    }
  }
}
