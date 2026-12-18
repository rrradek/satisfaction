import { describe, expect, it } from 'vitest';
import { LATE_SOUND_MS, audioPlan } from './audioPlan';
import { createDefaultState, type AppState } from './state';
import { timerMachine, type TimerAction } from './timerMachine';

const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 11, 11, 9, 0, 0);

let n = 0;
function step(state: AppState, action: TimerAction, now: number): AppState {
  return timerMachine(state, action, now, () => `id-${++n}`).state;
}

/** Reminders are off here, so these tests only look at the chime; `reminders.test.ts` covers bowls. */
function started(minutes = 45): AppState {
  return step({ ...createDefaultState(), dur: minutes * 60, remEvery: 0 }, { type: 'start' }, T0);
}

const chime = (at: number) => [{ sound: 'chime', at }];

describe('audioPlan: session end chime', () => {
  it('is empty in idle', () => {
    expect(audioPlan(createDefaultState(), T0)).toEqual([]);
  });

  it('start plans the chime at the session end', () => {
    expect(audioPlan(started(45), T0)).toEqual(chime(T0 + 45 * MIN));
  });

  it('pause cancels the chime', () => {
    const paused = step(started(45), { type: 'pause' }, T0 + 10 * MIN);
    expect(audioPlan(paused, T0 + 10 * MIN)).toEqual([]);
    expect(audioPlan(paused, T0 + 50 * MIN)).toEqual([]);
  });

  it('resume plans the chime at the end moved by the pause', () => {
    const paused = step(started(45), { type: 'pause' }, T0 + 10 * MIN);
    const resumed = step(paused, { type: 'resume' }, T0 + 13 * MIN);
    expect(audioPlan(resumed, T0 + 13 * MIN)).toEqual(chime(T0 + 48 * MIN));
  });

  it('„+5” moves the chime 5 min later', () => {
    const s = step(started(45), { type: 'plusFive' }, T0 + MIN);
    expect(audioPlan(s, T0 + MIN)).toEqual(chime(T0 + 50 * MIN));
  });

  it('abort cancels the chime', () => {
    const s = step(started(45), { type: 'abort' }, T0 + MIN);
    expect(audioPlan(s, T0 + MIN)).toEqual([]);
  });

  it('early end rings right away', () => {
    const s = step(started(45), { type: 'endEarly' }, T0 + 20 * MIN);
    expect(s.phase).toBe('done');
    expect(audioPlan(s, T0 + 20 * MIN)).toEqual(chime(T0 + 20 * MIN));
  });

  it('a normal end keeps the same chime, so it is not played twice', () => {
    const run = started(45);
    const done = step(run, { type: 'tick' }, T0 + 45 * MIN + 300);
    expect(done.phase).toBe('done');
    expect(audioPlan(done, T0 + 45 * MIN + 300)).toEqual(audioPlan(run, T0));
  });

  it('a chime more than 2 s overdue is dropped (no backlog after reopening)', () => {
    const run = started(45);
    expect(audioPlan(run, T0 + 45 * MIN + LATE_SOUND_MS)).toEqual(chime(T0 + 45 * MIN));
    expect(audioPlan(run, T0 + 45 * MIN + LATE_SOUND_MS + 1)).toEqual([]);
    const done = step(run, { type: 'tick' }, T0 + 60 * MIN);
    expect(audioPlan(done, T0 + 60 * MIN)).toEqual([]);
  });

  it('a 60 min pause ends the session without a chime', () => {
    const paused = step(started(45), { type: 'pause' }, T0 + 10 * MIN);
    const s = step(paused, { type: 'tick' }, T0 + 70 * MIN);
    expect(s.phase).toBe('idle');
    expect(audioPlan(s, T0 + 70 * MIN)).toEqual([]);
  });

  it('„+5 min skupienia” plans a new chime 5 min from now', () => {
    const done = step(started(45), { type: 'tick' }, T0 + 45 * MIN);
    const s = step(done, { type: 'plusFiveFocus' }, T0 + 47 * MIN);
    expect(audioPlan(s, T0 + 47 * MIN)).toEqual(chime(T0 + 52 * MIN));
  });
});

describe('audioPlan: break chime', () => {
  const B0 = T0 + 50 * MIN;
  const inBreak = (): AppState => step(createDefaultState(), { type: 'startBreak' }, B0);

  it('entering the break plans the chime at its end', () => {
    expect(audioPlan(inBreak(), B0)).toEqual(chime(B0 + 5 * MIN));
  });

  it('plays once: after the end tick (`brkRang`) nothing is planned', () => {
    const rang = step(inBreak(), { type: 'tick' }, B0 + 5 * MIN);
    expect(rang.brkRang).toBe(true);
    expect(audioPlan(rang, B0 + 5 * MIN)).toEqual([]);
  });

  it('„+5 min przerwy” within plan moves the chime 5 min later', () => {
    const s = step(inBreak(), { type: 'plusFiveBreak' }, B0 + 2 * MIN);
    expect(audioPlan(s, B0 + 2 * MIN)).toEqual(chime(B0 + 10 * MIN));
  });

  it('„+5 min przerwy” after the chime lets it play again', () => {
    const rang = step(inBreak(), { type: 'tick' }, B0 + 5 * MIN);
    const s = step(rang, { type: 'plusFiveBreak' }, B0 + 6 * MIN + 1000);
    expect(audioPlan(s, B0 + 6 * MIN + 1000)).toEqual(chime(B0 + 12 * MIN));
  });

  it('„Zacznij nową sesję” cancels a pending chime', () => {
    const s = step(inBreak(), { type: 'endBreak' }, B0 + 2 * MIN);
    expect(audioPlan(s, B0 + 2 * MIN)).toEqual([]);
  });
});
