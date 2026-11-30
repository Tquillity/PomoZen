import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as Comlink from 'comlink';
import type { TimerWorkerAPI } from '../types/worker-types';

vi.mock('comlink', () => ({
  expose: vi.fn(),
  releaseProxy: Symbol('releaseProxy'),
}));

const loadWorkerApi = async (): Promise<TimerWorkerAPI> => {
  vi.resetModules();
  vi.mocked(Comlink.expose).mockClear();
  await import('../workers/timer.worker');
  return vi.mocked(Comlink.expose).mock.calls[0][0] as TimerWorkerAPI;
};

describe('timer.worker', () => {
  let api: TimerWorkerAPI;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    api = await loadWorkerApi();
  });

  afterEach(() => {
    api.reset();
    vi.useRealTimers();
  });

  it('ticks once per second with 1 elapsed second', () => {
    const callback = vi.fn();
    api.start(callback);

    vi.advanceTimersByTime(999);
    expect(callback).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenLastCalledWith(1);

    vi.advanceTimersByTime(3000);
    expect(callback).toHaveBeenCalledTimes(4);
    expect(callback.mock.calls.every(([seconds]) => seconds === 1)).toBe(true);
  });

  it('reports the missed seconds after the thread was suspended', () => {
    const callback = vi.fn();
    api.start(callback);

    // Simulate sleep: the wall clock jumps 10s without timers firing.
    vi.setSystemTime(10_500);
    vi.advanceTimersByTime(1000);

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0][0]).toBeGreaterThanOrEqual(10);
  });

  it('stops ticking on pause and reset', () => {
    const callback = vi.fn();
    api.start(callback);
    vi.advanceTimersByTime(2000);
    api.pause();
    vi.advanceTimersByTime(5000);
    expect(callback).toHaveBeenCalledTimes(2);

    api.start(callback);
    vi.advanceTimersByTime(1000);
    api.reset();
    vi.advanceTimersByTime(5000);
    expect(callback).toHaveBeenCalledTimes(3);
  });

  it('replaces the callback when started again without running two loops', () => {
    const first = vi.fn();
    const second = vi.fn();
    api.start(first);
    vi.advanceTimersByTime(1000);
    api.start(second);
    vi.advanceTimersByTime(3000);

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(3);
  });

  it('releases the previous Comlink callback proxy when replaced or paused', () => {
    const releaseFirst = vi.fn();
    const releaseSecond = vi.fn();
    const first = Object.assign(vi.fn(), { [Comlink.releaseProxy]: releaseFirst });
    const second = Object.assign(vi.fn(), { [Comlink.releaseProxy]: releaseSecond });

    api.start(first);
    api.start(second);
    expect(releaseFirst).toHaveBeenCalledTimes(1);

    api.pause();
    expect(releaseSecond).toHaveBeenCalledTimes(1);
  });
});
