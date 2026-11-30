import { describe, it, expect, beforeEach, vi } from 'vitest';

const invoke = vi.fn((...args: unknown[]) => Promise.resolve(args.length));
const listeners = new Map<string, (event: { payload: unknown }) => void>();

vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => invoke(...args) }));
vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn((name: string, handler: (event: { payload: unknown }) => void) => {
    listeners.set(name, handler);
    return Promise.resolve(() => {});
  }),
}));
vi.mock('../services/worker.service', () => {
  const worker = { start: vi.fn(() => Promise.resolve()), pause: vi.fn(), reset: vi.fn() };
  return { getWorker: vi.fn(() => worker), terminateWorker: vi.fn(), onWorkerError: vi.fn() };
});

import { initDesktop } from '../services/desktop.service';
import { events } from '../services/event.service';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTimeStore } from '../store/useTimeStore';

interface SyncCall { endAt: number | null; isRunning: boolean; notificationTitle: string }
const syncPayloads = () =>
  invoke.mock.calls
    .filter(([command]) => command === 'sync_timer')
    .map(([, args]) => (args as { payload: SyncCall }).payload);

describe('desktop deadline with overflow', () => {
  beforeEach(async () => {
    localStorage.clear();
    invoke.mockClear();
    useSettingsStore.setState({ overflowEnabled: true, notificationsEnabled: true });
    useTimeStore.setState({ mode: 'pomodoro', isRunning: false, sessionEndAt: null, overflowStartedAt: null, timeLeft: 1500 });
    await initDesktop();
  });

  it('keeps the original deadline so Rust fires once, and ignores the Rust completion', async () => {
    const complete = vi.fn();
    const off = events.on('timer:complete', complete);

    const endAt = Date.now() - 10;
    useTimeStore.setState({ isRunning: true, sessionEndAt: endAt });
    await useTimeStore.getState().syncWithWallClock();
    expect(useTimeStore.getState().overflowStartedAt).toBe(endAt);
    expect(complete).toHaveBeenCalledTimes(1);

    // While overflowing, Rust keeps the same deadline (already fired => no repeat).
    const last = syncPayloads().at(-1)!;
    expect(last.isRunning).toBe(true);
    expect(last.endAt).toBe(endAt);
    expect(last.notificationTitle).toBe("Time's up!");

    // Rust's own timer://complete for that deadline must not complete again.
    listeners.get('timer://complete')!({ payload: { mode: 'pomodoro', endAt } });
    await Promise.resolve();
    expect(complete).toHaveBeenCalledTimes(1);
    expect(useTimeStore.getState().overflowStartedAt).toBe(endAt);

    // Finish: the deadline is cleared.
    useTimeStore.getState().finishOverflow();
    expect(syncPayloads().at(-1)!.endAt).toBeNull();
    off();
  });
});
