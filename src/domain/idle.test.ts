import { describe, expect, it } from 'vitest';
import {
  addFiveMinutes,
  currentSeconds,
  minutesFromAngle,
  parseEndTime,
  reduceIdle,
  subFiveMinutes,
} from './idle';
import { createDefaultState, type AppState } from './state';

const NOW = new Date(2026, 11, 11, 10, 44, 0, 0).getTime();
const at = (h: number, m: number, s = 0): number => new Date(2026, 11, 11, h, m, s, 0).getTime();
const angleOf = (minutes: number): number => (minutes / 60) * 2 * Math.PI;
const withDur = (minutes: number): AppState => ({ ...createDefaultState(), dur: minutes * 60 });

describe('±5 buttons (§7)', () => {
  it('rounds up to the next multiple of 5', () => {
    expect(addFiveMinutes(47)).toBe(50);
    expect(addFiveMinutes(45)).toBe(50);
  });
  it('rounds down to the previous multiple of 5, minimum 5', () => {
    expect(subFiveMinutes(47)).toBe(45);
    expect(subFiveMinutes(45)).toBe(40);
    expect(subFiveMinutes(5)).toBe(5);
    expect(subFiveMinutes(3)).toBe(5);
  });
  it('caps +5 at 180', () => {
    expect(addFiveMinutes(178)).toBe(180);
    expect(addFiveMinutes(180)).toBe(180);
  });
  it('applies through the reducer', () => {
    expect(reduceIdle(withDur(47), { type: 'addFive' }, NOW).dur).toBe(50 * 60);
    expect(reduceIdle(withDur(45), { type: 'subFive' }, NOW).dur).toBe(40 * 60);
  });
});

describe('dial angle → minutes (§7)', () => {
  it('rounds the angle to whole minutes', () => {
    expect(minutesFromAngle(angleOf(30.4), 30)).toBe(30);
    expect(minutesFromAngle(angleOf(30.6), 30)).toBe(31);
  });
  it('does not jump across 12 going up', () => {
    expect(minutesFromAngle(angleOf(5), 50)).toBe(60);
    expect(minutesFromAngle(angleOf(15), 45)).toBe(60);
  });
  it('does not jump across 12 going down', () => {
    expect(minutesFromAngle(angleOf(55), 10)).toBe(1);
    expect(minutesFromAngle(angleOf(45), 15)).toBe(1);
  });
  it('treats 0 as 60', () => {
    expect(minutesFromAngle(0, 30)).toBe(60);
    expect(minutesFromAngle(2 * Math.PI, 30)).toBe(60);
  });
  it('handles negative angles', () => {
    expect(minutesFromAngle(-angleOf(10), 50)).toBe(50);
  });
  it('drag clears the end lock', () => {
    const locked = { ...createDefaultState(), endLock: at(11, 30) };
    const next = reduceIdle(locked, { type: 'dragDial', angle: angleOf(20) }, NOW);
    expect(next.dur).toBe(20 * 60);
    expect(next.endLock).toBeNull();
  });
});

describe('keyboard steps', () => {
  it('moves by one minute', () => {
    expect(reduceIdle(withDur(45), { type: 'stepDial', delta: 1 }, NOW).dur).toBe(46 * 60);
    expect(reduceIdle(withDur(45), { type: 'stepDial', delta: -1 }, NOW).dur).toBe(44 * 60);
  });
  it('stays within 1–180', () => {
    expect(reduceIdle(withDur(1), { type: 'stepDial', delta: -1 }, NOW).dur).toBe(60);
    expect(reduceIdle(withDur(180), { type: 'stepDial', delta: 1 }, NOW).dur).toBe(180 * 60);
  });
});

describe('end time parsing (§7)', () => {
  it('accepts a time within 3 hours', () => {
    expect(parseEndTime('11:29', NOW)).toEqual({ ok: true, endLock: at(11, 29) });
  });
  it('accepts exactly 3 hours', () => {
    expect(parseEndTime('13:44', NOW)).toEqual({ ok: true, endLock: at(13, 44) });
  });
  it('treats an earlier time as tomorrow (and rejects it as too long)', () => {
    expect(parseEndTime('09:00', NOW)).toEqual({ ok: false, reason: 'tooLong' });
  });
  it('rolls over midnight to tomorrow when within range', () => {
    const late = at(23, 30);
    const result = parseEndTime('00:15', late);
    expect(result).toEqual({ ok: true, endLock: new Date(2026, 11, 12, 0, 15).getTime() });
  });
  it('rejects more than 180 minutes from now', () => {
    expect(parseEndTime('13:45', NOW)).toEqual({ ok: false, reason: 'tooLong' });
  });
  it('rejects less than 1 minute from now', () => {
    expect(parseEndTime('10:44', NOW)).toEqual({ ok: false, reason: 'tooShort' });
    expect(parseEndTime('10:45', at(10, 44, 30))).toEqual({ ok: false, reason: 'tooShort' });
  });
  it('accepts exactly 1 minute', () => {
    expect(parseEndTime('10:45', NOW)).toEqual({ ok: true, endLock: at(10, 45) });
  });
  it('rejects malformed input', () => {
    expect(parseEndTime('', NOW)).toEqual({ ok: false, reason: 'invalid' });
    expect(parseEndTime('25:00', NOW)).toEqual({ ok: false, reason: 'invalid' });
    expect(parseEndTime('abc', NOW)).toEqual({ ok: false, reason: 'invalid' });
  });
});

describe('end lock (§7)', () => {
  const locked: AppState = { ...createDefaultState(), endLock: at(11, 29) };

  it('shows a countdown that shrinks each second while the end stays put', () => {
    expect(currentSeconds(locked, NOW)).toBe(45 * 60);
    expect(currentSeconds(locked, NOW + 1000)).toBe(45 * 60 - 1);
    expect(reduceIdle(locked, { type: 'releaseEndLock' }, NOW + 1000).endLock).toBe(at(11, 29));
  });
  it('uses dur when there is no lock', () => {
    expect(currentSeconds(withDur(45), NOW)).toBe(2700);
  });
  it('keeps the lock at 60 s left and releases below it, restoring the previous duration', () => {
    expect(reduceIdle(locked, { type: 'releaseEndLock' }, at(11, 28)).endLock).toBe(at(11, 29));
    const released = reduceIdle(locked, { type: 'releaseEndLock' }, at(11, 28, 1));
    expect(released.endLock).toBeNull();
    expect(released.dur).toBe(2700);
  });
  it('setEndLock stores the end and keeps the previous duration', () => {
    const next = reduceIdle(withDur(30), { type: 'setEndLock', endLock: at(11, 29) }, NOW);
    expect(next.endLock).toBe(at(11, 29));
    expect(next.dur).toBe(30 * 60);
  });
  it('±5 clears the lock, based on the live minutes', () => {
    const next = reduceIdle(locked, { type: 'addFive' }, NOW);
    expect(next.endLock).toBeNull();
    expect(next.dur).toBe(50 * 60);
  });
});
