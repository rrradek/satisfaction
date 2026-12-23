import { describe, expect, it } from 'vitest';
import { audioPlan } from './audioPlan';
import { dueReminderFlash } from './reminderFlash';
import { createReminderMemory } from './reminderMemory';
import { reminderTimes } from './reminders';
import { createDefaultState, type AppState } from './state';
import { timerMachine, type TimerAction } from './timerMachine';

const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 11, 9, 0, 0);

function step(state: AppState, action: TimerAction, now: number): AppState {
  return timerMachine(state, action, now, () => 'id').state;
}

function started(at: number): AppState {
  return step({ ...createDefaultState(), dur: 45 * 60, remEvery: 10 }, { type: 'start' }, at);
}

/** 45 min session, a reminder every 10 min; paused 1 s after the first bowl, resumed 3 min later. */
function pausedAfterBowl(): { resumed: AppState; resumeAt: number } {
  const paused = step(started(T0), { type: 'pause' }, T0 + 10 * MIN + 1000);
  const resumeAt = T0 + 13 * MIN + 1000;
  return { resumed: step(paused, { type: 'resume' }, resumeAt), resumeAt };
}

describe('reminder memory', () => {
  it('without memory, a resume after a pause just after the bowl looks like a new recent bowl', () => {
    const { resumed, resumeAt } = pausedAfterBowl();
    expect(dueReminderFlash(resumed, resumeAt)).not.toBeNull();
  });

  it('plans no second bowl and no second flash after pause and resume', () => {
    const memory = createReminderMemory();
    memory.markDue(started(T0), T0 + 10 * MIN + 500); // the bowl and the flash have started
    const { resumed, resumeAt } = pausedAfterBowl();
    const bowls = audioPlan(resumed, resumeAt)
      .filter((p) => p.sound === 'bowl')
      .map((p) => p.at);
    expect(bowls).toHaveLength(3 + 1); // the shifted bowl 1 is still in the raw plan
    expect(memory.unseen(resumed, bowls)).toHaveLength(3);
    expect(dueReminderFlash(resumed, resumeAt, (times) => memory.unseen(resumed, times))).toBeNull();
  });

  it('still plans and flashes the next reminder', () => {
    const memory = createReminderMemory();
    memory.markDue(started(T0), T0 + 10 * MIN + 500);
    const { resumed } = pausedAfterBowl();
    const next = T0 + 23 * MIN; // 20 min of work plus the 3 min pause
    expect(memory.unseen(resumed, reminderTimes(resumed))[0]).toBe(next);
    expect(dueReminderFlash(resumed, next, (times) => memory.unseen(resumed, times))).toBe(next);
  });

  it('a pause between the bowl and the next tick uses the reminder up', () => {
    const memory = createReminderMemory(); // no markDue before the pause
    const paused = step(started(T0), { type: 'pause' }, T0 + 10 * MIN + 1000);
    memory.markDue(paused, T0 + 10 * MIN + 1250);
    const resumeAt = T0 + 13 * MIN + 1000;
    const resumed = step(paused, { type: 'resume' }, resumeAt);
    const bowls = audioPlan(resumed, resumeAt).filter((p) => p.sound === 'bowl').map((p) => p.at);
    expect(memory.unseen(resumed, bowls)).toHaveLength(3);
    expect(dueReminderFlash(resumed, resumeAt, (times) => memory.unseen(resumed, times))).toBeNull();
  });

  it('a pause before the bowl keeps it for later', () => {
    const memory = createReminderMemory();
    const paused = step(started(T0), { type: 'pause' }, T0 + 9 * MIN);
    memory.markDue(paused, T0 + 9 * MIN + 250);
    const resumed = step(paused, { type: 'resume' }, T0 + 12 * MIN);
    expect(memory.unseen(resumed, reminderTimes(resumed))).toHaveLength(4);
  });

  it('does not mix up two sessions', () => {
    const memory = createReminderMemory();
    memory.markDue(started(T0), T0 + 10 * MIN);
    const second = started(T0 + 60 * MIN);
    expect(memory.unseen(second, reminderTimes(second))).toHaveLength(4);
  });
});
