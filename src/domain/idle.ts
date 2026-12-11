// Idle phase logic (spec §7): dial angle → minutes, keyboard steps, ±5, end-time lock.
// Pure functions of `(state, action, now)`; no React, no DOM, no clock reads.
import type { AppState } from './state';

export const MIN_MINUTES = 1;
export const MAX_MINUTES = 180;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
/** An end lock with less than this left is released (§7). */
export const LOCK_RELEASE_MS = 60 * MS_PER_SECOND;

export const END_TIME_ERROR_TOO_LONG = 'Maksymalnie 3 godziny od teraz';
export const END_TIME_ERROR_TOO_SHORT = 'Za mało czasu, minimum minuta';

export type IdleAction =
  | { type: 'dragDial'; angle: number }
  | { type: 'stepDial'; delta: 1 | -1 }
  | { type: 'addFive' }
  | { type: 'subFive' }
  | { type: 'setEndLock'; endLock: number }
  | { type: 'releaseEndLock' };

export type EndTimeResult =
  | { ok: true; endLock: number }
  | { ok: false; reason: 'tooLong' | 'tooShort' | 'invalid' };

/** Session length in seconds as shown right now: live countdown to a locked end, else `dur`. */
export function currentSeconds(state: AppState, now: number): number {
  if (state.endLock !== null) {
    return Math.max(0, (state.endLock - now) / MS_PER_SECOND);
  }
  return state.dur;
}

function currentMinutes(state: AppState, now: number): number {
  return Math.round(currentSeconds(state, now) / SECONDS_PER_MINUTE);
}

function clampMinutes(minutes: number): number {
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, minutes));
}

/**
 * Converts a dial angle (radians clockwise from 12 o'clock) to minutes 1–60 (§7).
 * Never jumps across 12: from ≥ 45 to ≤ 15 gives 60, from ≤ 15 to ≥ 45 gives 1.
 */
export function minutesFromAngle(angle: number, previousMinutes: number): number {
  const turn = 2 * Math.PI;
  const normalized = ((angle % turn) + turn) % turn;
  let minutes = Math.round((normalized / turn) * 60);
  if (minutes === 0) minutes = 60;
  if (previousMinutes >= 45 && minutes <= 15) return 60;
  if (previousMinutes <= 15 && minutes >= 45) return 1;
  return minutes;
}

/** „+5”: next higher multiple of 5 (47 → 50, 45 → 50), at most 180. */
export function addFiveMinutes(minutes: number): number {
  return Math.min(MAX_MINUTES, (Math.floor(minutes / 5) + 1) * 5);
}

/** „−5”: next lower multiple of 5 (47 → 45, 45 → 40), at least 5. */
export function subFiveMinutes(minutes: number): number {
  return Math.max(5, (Math.ceil(minutes / 5) - 1) * 5);
}

/**
 * Parses an `HH:MM` end time against `now`. A time earlier than now means tomorrow.
 * More than 180 min from now or less than 1 min is an error (§7).
 */
export function parseEndTime(text: string, now: number): EndTimeResult {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return { ok: false, reason: 'invalid' };
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return { ok: false, reason: 'invalid' };

  const target = new Date(now);
  target.setHours(hours, minutes, 0, 0);
  if (target.getTime() < now) target.setDate(target.getDate() + 1);

  const diffMs = target.getTime() - now;
  if (diffMs > MAX_MINUTES * SECONDS_PER_MINUTE * MS_PER_SECOND) {
    return { ok: false, reason: 'tooLong' };
  }
  if (diffMs < LOCK_RELEASE_MS) return { ok: false, reason: 'tooShort' };
  return { ok: true, endLock: target.getTime() };
}

function withMinutes(state: AppState, minutes: number): AppState {
  return { ...state, dur: clampMinutes(minutes) * SECONDS_PER_MINUTE, endLock: null };
}

export function reduceIdle(state: AppState, action: IdleAction, now: number): AppState {
  switch (action.type) {
    case 'dragDial':
      return withMinutes(state, minutesFromAngle(action.angle, currentMinutes(state, now)));
    case 'stepDial':
      return withMinutes(state, currentMinutes(state, now) + action.delta);
    case 'addFive':
      return withMinutes(state, addFiveMinutes(currentMinutes(state, now)));
    case 'subFive':
      return withMinutes(state, subFiveMinutes(currentMinutes(state, now)));
    case 'setEndLock':
      return { ...state, endLock: action.endLock };
    case 'releaseEndLock':
      if (state.endLock !== null && state.endLock - now < LOCK_RELEASE_MS) {
        return { ...state, endLock: null };
      }
      return state;
  }
}
