import type { PlannedSound, Sound } from '../domain/audioPlan';
import { playSound, type Voice } from './synth';

/** The part of `AudioContext` the scheduler needs. */
export interface SchedulerContext {
  readonly currentTime: number;
  readonly state: AudioContextState;
  resume(): Promise<void>;
}

/** Schedules `sound` at `at` seconds on the context clock. */
export type PlayFn<C extends SchedulerContext> = (ctx: C, sound: Sound, at: number) => Voice;

export interface AudioScheduler {
  /**
   * Creates (or resumes) the `AudioContext`. Call it from a click handler: browsers only allow
   * audio after a user gesture (start, break, preview).
   */
  unlock(): void;
  /**
   * Makes the scheduled sounds match `plan`: sounds no longer planned are cancelled, new ones are
   * scheduled ahead in the `AudioContext`, unchanged ones are left alone (spec §17.2).
   */
  sync(plan: readonly PlannedSound[]): void;
  /** Plays `sound` right now (the „Odsłuchaj dźwięk misy” button). Call it from a click handler. */
  preview(sound: Sound): void;
}

interface Scheduled {
  item: PlannedSound;
  voice: Voice;
}

const keyOf = (item: PlannedSound): string => `${item.sound}@${item.at}`;

/**
 * Maps planned wall-clock times (ms epoch from `clock`) onto the context clock and keeps
 * the scheduled sounds in step with the plan. Without a context it only remembers the plan.
 */
export function createAudioScheduler<C extends SchedulerContext>(
  createContext: () => C | null,
  play: PlayFn<C>,
  clock: () => number,
): AudioScheduler {
  let ctx: C | null = null;
  let plan: readonly PlannedSound[] = [];
  const scheduled = new Map<string, Scheduled>();

  const schedule = (): void => {
    if (ctx === null || ctx.state !== 'running') return;
    const now = clock();
    const keys = new Set(plan.map(keyOf));
    for (const [key, entry] of scheduled) {
      if (keys.has(key)) continue;
      // A sound that is already due is playing (or has played): let it ring out.
      if (entry.item.at > now) entry.voice.stop();
      scheduled.delete(key);
    }
    for (const item of plan) {
      const key = keyOf(item);
      if (scheduled.has(key)) continue;
      const delay = Math.max(0, (item.at - now) / 1000);
      scheduled.set(key, { item, voice: play(ctx, item.sound, ctx.currentTime + delay) });
    }
  };

  /** The context clock may have stood still (suspended): schedule everything again. */
  const reschedule = (): void => {
    const now = clock();
    for (const entry of scheduled.values()) {
      if (entry.item.at > now) entry.voice.stop();
    }
    scheduled.clear();
    schedule();
  };

  return {
    unlock() {
      if (ctx === null) {
        ctx = createContext();
        if (ctx === null) return;
      }
      if (ctx.state === 'running') {
        schedule();
        return;
      }
      ctx.resume().then(reschedule, () => undefined);
    },
    preview(sound) {
      if (ctx === null) {
        ctx = createContext();
        if (ctx === null) return;
      }
      const context = ctx;
      if (context.state === 'running') {
        play(context, sound, context.currentTime);
        return;
      }
      context.resume().then(
        () => {
          play(context, sound, context.currentTime);
          reschedule();
        },
        () => undefined,
      );
    },
    sync(next) {
      plan = next;
      schedule();
    },
  };
}

/** App-wide scheduler. The context is created lazily, on the first `unlock()` from a click. */
export const audio: AudioScheduler = createAudioScheduler(
  () => (typeof AudioContext === 'undefined' ? null : new AudioContext()),
  playSound,
  () => Date.now(),
);
