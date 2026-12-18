import { describe, expect, it } from 'vitest';
import { createDefaultState, type AppState } from './state';
import { breakView, doneView } from './phaseText';

const T0 = new Date(2026, 0, 5, 10, 0, 0).getTime();
const MIN = 60_000;

function doneState(planned = 45 * 60): AppState {
  return { ...createDefaultState(), phase: 'done', planned, doneAt: T0 };
}

function breakState(len = 300): AppState {
  return { ...createDefaultState(), phase: 'break', brkStart: T0, brkLen: len };
}

describe('doneView (§11)', () => {
  it('shows the end time and the fixed title during the first minute', () => {
    const view = doneView(doneState(), T0 + 59_000);
    expect(view.range).toBe('Koniec o 10:00');
    expect(view.windowTitle).toBe('✓ Sesja zakończona');
    expect(view.time).toBe('45:59');
  });

  it('switches to the overtime texts after one minute', () => {
    const view = doneView(doneState(), T0 + MIN + 5_000);
    expect(view.range).toBe('Plan 45 min · +01:05 ponad plan');
    expect(view.windowTitle).toBe('✓ +01:05 ponad plan');
    expect(view.time).toBe('46:05');
    expect(view.overMinutes).toBeCloseTo(65 / 60);
  });
});

describe('breakView (§12)', () => {
  it('counts down inside the plan', () => {
    const view = breakView(breakState(), T0 + 30_000);
    expect(view.time).toBe('04:30');
    expect(view.range).toBe('Przerwa do 10:05');
    expect(view.windowTitle).toBe('Przerwa 04:30');
    expect(view.overMinutes).toBe(0);
  });

  it('counts the whole break up past the plan', () => {
    const view = breakView(breakState(), T0 + 5 * MIN + 1_000);
    expect(view.time).toBe('05:01');
    expect(view.range).toBe('Plan 5 min · ponad plan +00:01');
    expect(view.windowTitle).toBe('Przerwa +00:01');
    expect(view.remainingMinutes).toBe(0);
  });
});
