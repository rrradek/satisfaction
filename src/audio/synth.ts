import type { Sound } from '../domain/audioPlan';

/** One sine of a sound: frequency, start offset, attack, peak gain and decay (seconds). */
export interface Tone {
  freq: number;
  offset: number;
  attack: number;
  peak: number;
  decay: number;
}

/** Bowl (§10): four sines together, linear attack 0.06 s to 0.16 × amplitude, exponential decay. */
const BOWL_ATTACK = 0.06;
const BOWL_PEAK = 0.16;
export const BOWL: readonly Tone[] = [
  { freq: 392, amp: 1, decay: 4.2 },
  { freq: 394.6, amp: 0.7, decay: 4.2 },
  { freq: 392 * 2.71, amp: 0.22, decay: 2.6 },
  { freq: 392 * 5.4, amp: 0.06, decay: 1.4 },
].map(({ freq, amp, decay }) => ({ freq, offset: 0, attack: BOWL_ATTACK, peak: BOWL_PEAK * amp, decay }));

/** End chime (§11): 660, 880, 1320 Hz one after another every 0.18 s, attack 0.02 s to 0.22, decay ~1.2 s. */
export const CHIME: readonly Tone[] = [660, 880, 1320].map((freq, i) => ({
  freq,
  offset: i * 0.18,
  attack: 0.02,
  peak: 0.22,
  decay: 1.2,
}));

export const SOUNDS: Readonly<Record<Sound, readonly Tone[]>> = { bowl: BOWL, chime: CHIME };

/** Exponential ramps cannot reach 0; this is inaudible. */
const SILENT = 0.0001;

/** A scheduled sound that can still be cancelled before (or while) it plays. */
export interface Voice {
  stop(): void;
}

/**
 * Schedules `sound` to start at `at` on the context clock (`ctx.currentTime` seconds).
 * Everything is set up ahead, so it plays on time even when the window's timers are throttled (§17.2).
 */
export function playSound(ctx: BaseAudioContext, sound: Sound, at: number): Voice {
  const nodes: { osc: OscillatorNode; gain: GainNode }[] = [];
  for (const p of SOUNDS[sound]) {
    const start = at + p.offset;
    const peakAt = start + p.attack;
    const end = peakAt + p.decay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(p.freq, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(p.peak, peakAt);
    gain.gain.exponentialRampToValueAtTime(SILENT, end);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(end);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    nodes.push({ osc, gain });
  }
  return {
    stop() {
      for (const { osc, gain } of nodes) {
        osc.onended = null;
        osc.disconnect();
        gain.disconnect();
      }
    },
  };
}
