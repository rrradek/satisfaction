import { describe, expect, it } from 'vitest';
import type { PlannedSound, Sound } from '../domain/audioPlan';
import { createAudioScheduler, type SchedulerContext } from './scheduler';

const T0 = Date.UTC(2026, 11, 11, 9, 0, 0);

interface Played {
  sound: Sound;
  at: number;
  stopped: boolean;
}

function setup(initialState: AudioContextState = 'running') {
  let now = T0;
  let resumed: () => void = () => undefined;
  const ctx: SchedulerContext & { currentTime: number; state: AudioContextState } = {
    currentTime: 100,
    state: initialState,
    resume: () =>
      new Promise<void>((resolve) => {
        resumed = () => {
          ctx.state = 'running';
          resolve();
        };
      }),
  };
  const played: Played[] = [];
  let created = 0;
  const scheduler = createAudioScheduler(
    () => {
      created += 1;
      return ctx;
    },
    (_ctx, sound, at) => {
      const p: Played = { sound, at, stopped: false };
      played.push(p);
      return {
        stop() {
          p.stopped = true;
        },
      };
    },
    () => now,
  );
  return {
    scheduler,
    ctx,
    played,
    created: () => created,
    advance(ms: number) {
      now += ms;
      ctx.currentTime += ms / 1000;
    },
    resume: () => resumed(),
  };
}

const chime = (at: number): PlannedSound[] => [{ sound: 'chime', at }];

describe('audio scheduler', () => {
  it('creates no context before the first click and schedules the plan once unlocked', () => {
    const t = setup();
    t.scheduler.sync(chime(T0 + 60_000));
    expect(t.created()).toBe(0);
    expect(t.played).toEqual([]);
    t.scheduler.unlock();
    expect(t.created()).toBe(1);
    expect(t.played).toEqual([{ sound: 'chime', at: 160, stopped: false }]);
    t.scheduler.unlock();
    expect(t.created()).toBe(1);
    expect(t.played).toHaveLength(1);
  });

  it('schedules ahead on the context clock and leaves an unchanged plan alone', () => {
    const t = setup();
    t.scheduler.unlock();
    t.scheduler.sync(chime(T0 + 60_000));
    t.advance(30_000);
    t.scheduler.sync(chime(T0 + 60_000));
    expect(t.played).toEqual([{ sound: 'chime', at: 160, stopped: false }]);
  });

  it('pause and abort (chime gone from the plan) cancel the scheduled chime', () => {
    const t = setup();
    t.scheduler.unlock();
    t.scheduler.sync(chime(T0 + 60_000));
    t.advance(10_000);
    t.scheduler.sync([]);
    expect(t.played[0]?.stopped).toBe(true);
  });

  it('a moved chime („+5”, resume) is cancelled and scheduled again', () => {
    const t = setup();
    t.scheduler.unlock();
    t.scheduler.sync(chime(T0 + 60_000));
    t.advance(10_000);
    t.scheduler.sync(chime(T0 + 360_000));
    expect(t.played).toEqual([
      { sound: 'chime', at: 160, stopped: true },
      { sound: 'chime', at: 110 + 350, stopped: false },
    ]);
  });

  it('a chime that is already due rings out when it leaves the plan', () => {
    const t = setup();
    t.scheduler.unlock();
    t.scheduler.sync(chime(T0 + 60_000));
    t.advance(60_000);
    t.scheduler.sync([]);
    expect(t.played[0]?.stopped).toBe(false);
  });

  it('a slightly overdue sound plays right away', () => {
    const t = setup();
    t.scheduler.unlock();
    t.scheduler.sync(chime(T0 - 500));
    expect(t.played).toEqual([{ sound: 'chime', at: 100, stopped: false }]);
  });

  it('waits for a suspended context to resume, then schedules from its clock', async () => {
    const t = setup('suspended');
    t.scheduler.sync(chime(T0 + 60_000));
    t.scheduler.unlock();
    expect(t.played).toEqual([]);
    t.advance(5_000);
    t.ctx.currentTime = 100;
    t.resume();
    await Promise.resolve();
    await Promise.resolve();
    expect(t.played).toEqual([{ sound: 'chime', at: 155, stopped: false }]);
  });

  it('does nothing when the browser has no AudioContext', () => {
    const scheduler = createAudioScheduler<SchedulerContext>(
      () => null,
      () => {
        throw new Error('must not play');
      },
      () => T0,
    );
    scheduler.unlock();
    expect(() => scheduler.sync(chime(T0 + 1000))).not.toThrow();
  });
});
