import { describe, expect, it } from 'vitest';
import { audioPlan } from './audioPlan';
import { REMINDER_OPTIONS, reminderOptionLabel, reminderTimes, reminderTooltip } from './reminders';
import { createDefaultState, type AppState } from './state';
import { timerMachine, type TimerAction } from './timerMachine';

const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 11, 9, 0, 0);

function step(state: AppState, action: TimerAction, now: number): AppState {
  return timerMachine(state, action, now, () => 'id').state;
}
function started(minutes: number, remEvery = 10): AppState {
  return step({ ...createDefaultState(), dur: minutes * 60, remEvery }, { type: 'start' }, T0);
}
const mins = (times: number[]): number[] => times.map((t) => (t - T0) / MIN);
const bowls = (s: AppState, now: number): number[] =>
  audioPlan(s, now)
    .filter((p) => p.sound === 'bowl')
    .map((p) => (p.at - T0) / MIN);

describe('reminderTimes', () => {
  it('45 min session, every 10 min: 10, 20, 30, 40 (not 43+)', () => {
    expect(mins(reminderTimes(started(45)))).toEqual([10, 20, 30, 40]);
  });

  it('skips a multiple that falls in the last 2 minutes', () => {
    expect(mins(reminderTimes(started(12, 10)))).toEqual([10]);
    expect(mins(reminderTimes(started(11, 10)))).toEqual([]);
  });

  it('5 min interval in a 12 min session: 5 and 10', () => {
    expect(mins(reminderTimes(started(12, 5)))).toEqual([5, 10]);
  });

  it('is empty when off, in idle and while paused', () => {
    expect(reminderTimes(started(45, 0))).toEqual([]);
    expect(reminderTimes(createDefaultState())).toEqual([]);
    expect(reminderTimes(step(started(45), { type: 'pause' }, T0 + 12 * MIN))).toEqual([]);
  });

  it('a pause shifts the later times', () => {
    const paused = step(started(45), { type: 'pause' }, T0 + 12 * MIN);
    const resumed = step(paused, { type: 'resume' }, T0 + 15 * MIN);
    expect(bowls(resumed, T0 + 15 * MIN)).toEqual([23, 33, 43]);
  });

  it('„+5” adds bowls that now fit before the last 2 min', () => {
    expect(mins(reminderTimes(started(41)))).toEqual([10, 20, 30]);
    const s = step(started(41), { type: 'plusFive' }, T0 + MIN);
    expect(mins(reminderTimes(s))).toEqual([10, 20, 30, 40]);
  });
});

describe('audioPlan with reminders', () => {
  it('contains bowls plus the chime', () => {
    const plan = audioPlan(started(45), T0);
    expect(bowls(started(45), T0)).toEqual([10, 20, 30, 40]);
    expect(plan.at(-1)).toEqual({ sound: 'chime', at: T0 + 45 * MIN });
  });

  it('changing the setting during a session re-plans', () => {
    const s = started(45, 10);
    expect(bowls({ ...s, remEvery: 15 }, T0 + MIN)).toEqual([15, 30]);
    expect(bowls({ ...s, remEvery: 0 }, T0 + MIN)).toEqual([]);
  });

  it('bowls already past are not planned again', () => {
    expect(bowls(started(45), T0 + 25 * MIN)).toEqual([30, 40]);
  });

  it('no bowls in done', () => {
    const done = step(started(45), { type: 'endEarly' }, T0 + 5 * MIN);
    expect(bowls(done, T0 + 5 * MIN)).toEqual([]);
  });
});

describe('labels', () => {
  it('match the spec texts', () => {
    expect(REMINDER_OPTIONS.map(reminderOptionLabel)).toEqual([
      'Wyłączone',
      'co 5 min',
      'co 10 min',
      'co 15 min',
      'co 20 min',
      'co 25 min',
    ]);
    expect(reminderTooltip(0)).toBe('Przypomnienia wyłączone');
    expect(reminderTooltip(10)).toBe('Przypomnienie co 10 min');
  });
});
