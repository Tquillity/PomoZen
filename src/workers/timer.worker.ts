import * as Comlink from 'comlink';
import type { TimerWorkerAPI } from '../types/worker-types';

type TickCallback = (elapsedSeconds: number) => void;

let timerId: number | null = null;
let expectedTime: number = 0;
let currentCallback: TickCallback | null = null;

/** Free the MessagePort behind a Comlink callback proxy (no-op for plain functions). */
const releaseCallback = (callback: TickCallback | null) => {
  if (!callback) return;
  const release = (callback as unknown as Record<PropertyKey, unknown>)[Comlink.releaseProxy];
  if (typeof release === 'function') {
    try {
      release.call(callback);
    } catch {
      // Already released.
    }
  }
};

const api: TimerWorkerAPI = {
  /**
   * Start ticking about once per second. If the loop is already running,
   * the callback is replaced (so a restarted session gets its own callback)
   * and the loop keeps its rhythm.
   */
  start(callback) {
    if (currentCallback !== callback) {
      releaseCallback(currentCallback);
      currentCallback = callback;
    }

    if (timerId !== null) return;

    expectedTime = Date.now() + 1000;

    const tick = () => {
      const now = Date.now();
      const drift = now - expectedTime;

      const secondsElapsed = 1 + Math.max(0, Math.floor(drift / 1000));

      currentCallback?.(secondsElapsed);

      expectedTime += secondsElapsed * 1000;

      timerId = self.setTimeout(tick, Math.max(0, expectedTime - Date.now()));
    };

    timerId = self.setTimeout(tick, 1000);
  },

  pause() {
    if (timerId !== null) {
      self.clearTimeout(timerId);
      timerId = null;
    }
    releaseCallback(currentCallback);
    currentCallback = null;
  },

  reset() {
    this.pause();
    expectedTime = 0;
  }
};

Comlink.expose(api);
