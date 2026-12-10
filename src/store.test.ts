import { describe, expect, it, vi } from 'vitest';
import { createDefaultState } from './domain/state';
import { createStore } from './store';

describe('store', () => {
  it('persists the full state on every dispatch and notifies', () => {
    const persist = vi.fn();
    const listener = vi.fn();
    const s = createStore(createDefaultState(), () => 1000, persist);
    s.subscribe(listener);
    s.dispatch({ type: 'patch', patch: { dur: 600 } });
    expect(s.getSnapshot().state.dur).toBe(600);
    expect(persist).toHaveBeenCalledWith(s.getSnapshot().state);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('ticks every 250 ms', () => {
    vi.useFakeTimers();
    let t = 0;
    const s = createStore(createDefaultState(), () => t, vi.fn());
    const listener = vi.fn();
    s.subscribe(listener);
    s.start();
    t = 250;
    vi.advanceTimersByTime(250);
    expect(s.getSnapshot().now).toBe(250);
    expect(listener).toHaveBeenCalledTimes(1);
    s.stop();
    vi.useRealTimers();
  });
});
