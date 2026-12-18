import { describe, expect, it } from 'vitest';
import { BOWL, CHIME, playSound } from './synth';

type Call = [string, number, number];

class FakeParam {
  calls: Call[] = [];
  constructor(private readonly name: string) {}
  setValueAtTime(v: number, t: number) {
    this.calls.push([`${this.name}.set`, v, t]);
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.calls.push([`${this.name}.linear`, v, t]);
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    this.calls.push([`${this.name}.exp`, v, t]);
  }
}

class FakeNode {
  connectedTo: unknown[] = [];
  disconnected = false;
  connect(node: unknown) {
    this.connectedTo.push(node);
  }
  disconnect() {
    this.disconnected = true;
  }
}

class FakeOsc extends FakeNode {
  type = '';
  frequency = new FakeParam('freq');
  startAt: number | null = null;
  stopAt: number | null = null;
  onended: (() => void) | null = null;
  start(t: number) {
    this.startAt = t;
  }
  stop(t: number) {
    this.stopAt = t;
  }
}

class FakeGain extends FakeNode {
  gain = new FakeParam('gain');
}

function fakeContext() {
  const oscs: FakeOsc[] = [];
  const gains: FakeGain[] = [];
  const destination = { name: 'destination' };
  const ctx = {
    currentTime: 0,
    destination,
    createOscillator() {
      const o = new FakeOsc();
      oscs.push(o);
      return o;
    },
    createGain() {
      const g = new FakeGain();
      gains.push(g);
      return g;
    },
  };
  return { ctx: ctx as unknown as BaseAudioContext, oscs, gains, destination };
}

describe('sound synthesis', () => {
  it('bowl (§10): four sines together with the spec frequencies, amplitudes and decays', () => {
    expect(BOWL.map((t) => t.freq)).toEqual([392, 394.6, 392 * 2.71, 392 * 5.4]);
    expect(BOWL[2]?.freq).toBeCloseTo(1062.3, 1);
    expect(BOWL[3]?.freq).toBeCloseTo(2116.8, 1);
    expect(BOWL.map((t) => t.peak)).toEqual([0.16, 0.16 * 0.7, 0.16 * 0.22, 0.16 * 0.06]);
    expect(BOWL.map((t) => t.decay)).toEqual([4.2, 4.2, 2.6, 1.4]);
    expect(BOWL.every((t) => t.offset === 0 && t.attack === 0.06)).toBe(true);
  });

  it('chime (§11): 660, 880, 1320 Hz every 0.18 s, attack 0.02 s to 0.22, decay 1.2 s', () => {
    expect(CHIME.map((t) => t.freq)).toEqual([660, 880, 1320]);
    expect(CHIME.map((t) => t.offset)).toEqual([0, 0.18, 0.36]);
    expect(CHIME.every((t) => t.attack === 0.02 && t.peak === 0.22 && t.decay === 1.2)).toBe(true);
  });

  it('schedules each sine ahead with a linear attack and an exponential decay', () => {
    const f = fakeContext();
    playSound(f.ctx, 'chime', 10);
    expect(f.oscs).toHaveLength(3);
    const [osc, gain] = [f.oscs[1], f.gains[1]];
    expect(osc?.type).toBe('sine');
    expect(osc?.startAt).toBeCloseTo(10.18);
    expect(osc?.frequency.calls).toEqual([['freq.set', 880, 10.18]]);
    expect(gain?.gain.calls[0]).toEqual(['gain.set', 0, 10.18]);
    expect(gain?.gain.calls[1]?.[0]).toBe('gain.linear');
    expect(gain?.gain.calls[1]?.[1]).toBe(0.22);
    expect(gain?.gain.calls[1]?.[2]).toBeCloseTo(10.2);
    expect(gain?.gain.calls[2]?.[0]).toBe('gain.exp');
    expect(gain?.gain.calls[2]?.[2]).toBeCloseTo(11.4);
    expect(osc?.stopAt).toBeCloseTo(11.4);
    expect(osc?.connectedTo).toEqual([gain]);
    expect(gain?.connectedTo).toEqual([f.destination]);
  });

  it('stop() silences a scheduled sound', () => {
    const f = fakeContext();
    playSound(f.ctx, 'bowl', 5).stop();
    expect(f.oscs).toHaveLength(4);
    expect(f.oscs.every((o) => o.disconnected)).toBe(true);
    expect(f.gains.every((g) => g.disconnected)).toBe(true);
  });
});
