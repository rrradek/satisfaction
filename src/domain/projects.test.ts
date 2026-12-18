import { describe, expect, it } from 'vitest';
import {
  PROJECT_COLORS,
  PROJECT_NAME_MAX_LENGTH,
  canAddProject,
  canDeleteProject,
  firstFreeColor,
  reduceProjects,
} from './projects';
import { createDefaultState, reduce, type AppState } from './state';

function withProjects(count: number): AppState {
  const base = createDefaultState();
  const projects = PROJECT_COLORS.slice(0, count).map((color, i) => ({
    id: `p${i}`,
    name: `Project ${i}`,
    color,
  }));
  return { ...base, projects, pid: 'p0' };
}

describe('projects (spec §8)', () => {
  it('allows at most 7 projects', () => {
    expect(canAddProject(withProjects(6).projects)).toBe(true);
    expect(canAddProject(withProjects(7).projects)).toBe(false);
    const full = withProjects(7);
    const next = reduceProjects(full, { type: 'saveProject', id: 'new', name: 'Eighth', color: PROJECT_COLORS[7] ?? '' });
    expect(next).toBe(full);
  });

  it('gives a new project the first free color and selects it', () => {
    const state = createDefaultState();
    expect(firstFreeColor(state.projects)).toBe('#22b35e');
    const next = reduce(state, { type: 'saveProject', id: 'n', name: ' Nowy ', color: '#22b35e' }, 0);
    expect(next.projects).toHaveLength(3);
    expect(next.projects[2]).toEqual({ id: 'n', name: 'Nowy', color: '#22b35e' });
    expect(next.pid).toBe('n');
  });

  it('rejects a color taken by another project but keeps own color on edit', () => {
    const state = createDefaultState();
    const taken = state.projects[1]?.color ?? '';
    expect(reduceProjects(state, { type: 'saveProject', id: 'focus-doubler', name: 'X', color: taken })).toBe(state);
    const own = reduceProjects(state, { type: 'saveProject', id: 'focus-doubler', name: 'Renamed', color: '#4f46e5' });
    expect(own.projects[0]).toEqual({ id: 'focus-doubler', name: 'Renamed', color: '#4f46e5' });
    expect(own.pid).toBe(state.pid);
  });

  it('blocks saving with an empty name and trims to the max length', () => {
    const state = createDefaultState();
    expect(reduceProjects(state, { type: 'saveProject', id: 'n', name: '   ', color: '#22b35e' })).toBe(state);
    const long = reduceProjects(state, { type: 'saveProject', id: 'n', name: 'x'.repeat(40), color: '#22b35e' });
    expect(long.projects[2]?.name).toHaveLength(PROJECT_NAME_MAX_LENGTH);
  });

  it('selects the first project after deleting the selected one', () => {
    const state = { ...withProjects(3), pid: 'p2' };
    const next = reduceProjects(state, { type: 'deleteProject', id: 'p2' });
    expect(next.projects.map((p) => p.id)).toEqual(['p0', 'p1']);
    expect(next.pid).toBe('p0');
    const other = reduceProjects({ ...state, pid: 'p1' }, { type: 'deleteProject', id: 'p0' });
    expect(other.pid).toBe('p1');
    const middle = reduceProjects({ ...state, pid: 'p0' }, { type: 'deleteProject', id: 'p0' });
    expect(middle.pid).toBe('p1');
  });

  it('does not delete the last project', () => {
    const state = withProjects(1);
    expect(canDeleteProject(state.projects)).toBe(false);
    expect(reduceProjects(state, { type: 'deleteProject', id: 'p0' })).toBe(state);
  });

  it('selectProject ignores unknown ids', () => {
    const state = createDefaultState();
    expect(reduceProjects(state, { type: 'selectProject', id: 'youtube' }).pid).toBe('youtube');
    expect(reduceProjects(state, { type: 'selectProject', id: 'nope' })).toBe(state);
  });
});
