import { describe, expect, it } from 'vitest';
import { createDefaultState } from './state';

describe('createDefaultState', () => {
  it('starts with the indigo project color from spec §8 and §4', () => {
    const state = createDefaultState();
    const focusDoubler = state.projects.find((project) => project.name === 'Focus Doubler');

    expect(focusDoubler?.color).toBe('#4f46e5');
  });
});
