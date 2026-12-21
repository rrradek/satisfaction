import { describe, expect, it } from 'vitest';
import { LATE_SOUND_MS } from './audioPlan';
import { dueReminderFlash } from './reminderFlash';
import { createDefaultState, type AppState } from './state';
import { timerMachine, type TimerAction } from './timerMachine';

const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 11, 9, 0, 0);

let n = 0;
function step(state: AppState, action: TimerAction, now: number): AppState {
  return timerMachine(state, action, now, () => `id-${++n}`).state;
}

function started(minutes = 45, remEvery = 10): AppState {
  return step({ ...createDefaultState(), dur: minutes * 60, remEvery }, { type: 'start' }, T0);
}

describe('dueReminderFlash', () => {
  it('is due at each reminder time in run', () => {
    const run = started(45, 10);
    expect(dueReminderFlash(run, T0 + 10 * MIN)).toBe(T0 + 10 * MIN);
    expect(dueReminderFlash(run, T0 + 20 * MIN + 500)).toBe(T0 + 20 * MIN);
    expect(dueReminderFlash(run, T0 + 30 * MIN)).toBe(T0 + 30 * MIN);
  });

  it('is not due between reminder times or before the first one', () => {
    const run = started(45, 10);
    expect(dueReminderFlash(run, T0)).toBeNull();
    expect(dueReminderFlash(run, T0 + 10 * MIN - 1)).toBeNull();
    expect(dueReminderFlash(run, T0 + 15 * MIN)).toBeNull();
  });

  it('is dropped once the time is more than ~2 s past', () => {
    const run = started(45, 10);
    expect(dueReminderFlash(run, T0 + 10 * MIN + LATE_SOUND_MS)).toBe(T0 + 10 * MIN);
    expect(dueReminderFlash(run, T0 + 10 * MIN + LATE_SOUND_MS + 1)).toBeNull();
  });

  it('is not due with reminders off', () => {
    expect(dueReminderFlash(started(45, 0), T0 + 10 * MIN)).toBeNull();
  });

  it('is not due in the last 2 minutes', () => {
    expect(dueReminderFlash(started(20, 5), T0 + 15 * MIN)).toBe(T0 + 15 * MIN);
    // 16 min session: the 15 min mark leaves only 1 min.
    expect(dueReminderFlash(started(16, 5), T0 + 15 * MIN)).toBeNull();
  });

  it('is not due while paused', () => {
    const paused = step(started(45, 10), { type: 'pause' }, T0 + 9 * MIN);
    expect(dueReminderFlash(paused, T0 + 10 * MIN)).toBeNull();
  });

  it('shifts the flash time with a pause, like the bowl', () => {
    const paused = step(started(45, 10), { type: 'pause' }, T0 + 5 * MIN);
    const resumed = step(paused, { type: 'resume' }, T0 + 8 * MIN);
    expect(dueReminderFlash(resumed, T0 + 10 * MIN)).toBeNull();
    expect(dueReminderFlash(resumed, T0 + 13 * MIN)).toBe(T0 + 13 * MIN);
  });

  it('is not due in idle', () => {
    expect(dueReminderFlash(createDefaultState(), T0 + 10 * MIN)).toBeNull();
  });

  it('is not due in done or break', () => {
    const done = step(started(45, 10), { type: 'endEarly' }, T0 + 10 * MIN);
    expect(done.phase).toBe('done');
    expect(dueReminderFlash(done, T0 + 10 * MIN)).toBeNull();
    const brk = step(done, { type: 'startBreak' }, T0 + 10 * MIN);
    expect(brk.phase).toBe('break');
    expect(dueReminderFlash(brk, T0 + 10 * MIN)).toBeNull();
  });
});
