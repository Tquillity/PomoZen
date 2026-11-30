import { describe, it, expect, beforeEach, vi } from 'vitest';

const invoke = vi.fn((command: string, ...rest: unknown[]) => {
  if (command === 'get_desktop_settings') return Promise.resolve({ version: '1.4.0' });
  return Promise.resolve(rest.length);
});
const listeners = new Map<string, (event: { payload: unknown }) => void>();

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (command: string, ...args: unknown[]) => invoke(command, ...args),
}));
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
const checkForUpdates = vi.fn();
vi.mock('../services/updater.service', () => ({
  checkForUpdates: () => checkForUpdates(),
  hasPendingUpdate: () => false,
  installUpdate: vi.fn(),
}));

import { format } from 'date-fns';

import { handleIdlePause, handleManualUpdateCheck, initDesktop } from '../services/desktop.service';
import { buildSessionEndActions, extendFinishedFocus } from '../services/notificationActions';
import { detectJustUpdated, LAST_SEEN_VERSION_KEY } from '../services/releaseNotes.service';
import { useCommitmentStore } from '../store/useCommitmentStore';
import { useIntentionStore } from '../store/useIntentionStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTimeStore } from '../store/useTimeStore';

interface SyncCall {
  mode: string;
  isRunning: boolean;
  endAt: number | null;
  countUpSince: number | null;
  countUpSeconds: number;
  overflow: boolean;
  intention: string | null;
  actions: Array<{ id: string; label: string }>;
}
const lastSync = () =>
  invoke.mock.calls
    .filter(([command]) => command === 'sync_timer')
    .map(([, args]) => (args as { payload: SyncCall }).payload)
    .at(-1)!;
const invoked = (command: string) => invoke.mock.calls.filter(([c]) => c === command);

describe('desktop native integration', () => {
  beforeEach(async () => {
    localStorage.clear();
    invoke.mockClear();
    useSettingsStore.setState({
      overflowEnabled: false,
      notificationsEnabled: true,
      commitmentMode: false,
      autoStartBreaks: false,
      autoStartPomodoros: false,
    });
    useTimeStore.setState({
      mode: 'pomodoro',
      isRunning: false,
      sessionEndAt: null,
      overflowStartedAt: null,
      flowStartedAt: null,
      countUpSeconds: 0,
      timeLeft: 1500,
      pomodorosCompleted: 0,
      history: {},
    });
    useIntentionStore.setState({ currentIntention: null });
    useCommitmentStore.setState({ pending: null });
    await initDesktop();
  });

  it('sends the Flow start so Rust can count up', () => {
    const flowStartedAt = Date.now() - 60_000;
    useTimeStore.setState({ mode: 'flow', isRunning: true, flowStartedAt, timeLeft: 0 });
    const sync = lastSync();
    expect(sync.countUpSince).toBe(flowStartedAt);
    expect(sync.overflow).toBe(false);

    useTimeStore.setState({ isRunning: false, flowStartedAt: null, countUpSeconds: 754 });
    expect(lastSync().countUpSince).toBeNull();
    expect(lastSync().countUpSeconds).toBe(754);
  });

  it('marks overflow and keeps the original deadline', () => {
    const endAt = Date.now() - 5_000;
    useTimeStore.setState({ isRunning: true, overflowStartedAt: endAt, sessionEndAt: null, timeLeft: 0 });
    const sync = lastSync();
    expect(sync.overflow).toBe(true);
    expect(sync.countUpSince).toBe(endAt);
    expect(sync.endAt).toBe(endAt);
  });

  it('includes the current intention', () => {
    useIntentionStore.setState({ currentIntention: 'Write the intro' });
    expect(lastSync().intention).toBe('Write the intro');
  });

  it('offers start, +5 and skip buttons for a focus session without auto-start', () => {
    expect(buildSessionEndActions().map((a) => a.id)).toEqual(['start', 'extend', 'skip']);
    useSettingsStore.setState({ autoStartBreaks: true });
    expect(buildSessionEndActions().map((a) => a.id)).toEqual(['extend', 'skip']);
    useSettingsStore.setState({ overflowEnabled: true });
    expect(buildSessionEndActions().map((a) => a.id)).toEqual(['finish']);
    useTimeStore.setState({ mode: 'short' });
    useSettingsStore.setState({ overflowEnabled: false });
    expect(buildSessionEndActions()).toEqual([{ id: 'start', label: 'Start focus' }]);
  });

  it('shows the main window when the tray triggers a commitment confirmation', () => {
    useSettingsStore.setState({ commitmentMode: true });
    useTimeStore.setState({ isRunning: true, sessionEndAt: Date.now() + 600_000, timeLeft: 600 });
    listeners.get('tray://action')!({ payload: 'reset' });
    expect(useCommitmentStore.getState().pending).toEqual({ kind: 'reset' });
    expect(invoked('desktop_action').at(-1)?.[1]).toEqual({ action: 'window:show' });
  });

  it('pauses on idle and gives the away time back', () => {
    useTimeStore.setState({ isRunning: true, sessionEndAt: Date.now() + 600_000, timeLeft: 600 });
    handleIdlePause({ idleSeconds: 300 });
    const state = useTimeStore.getState();
    expect(state.isRunning).toBe(false);
    expect(state.timeLeft).toBe(900);
  });

  it('ignores idle during a break', () => {
    useTimeStore.setState({ mode: 'short', isRunning: true, sessionEndAt: Date.now() + 60_000, timeLeft: 60 });
    handleIdlePause({ idleSeconds: 300 });
    expect(useTimeStore.getState().isRunning).toBe(true);
  });

  it('+5 min continues the finished pomodoro without counting it twice', async () => {
    const day = format(new Date(), 'yyyy-MM-dd');
    useTimeStore.setState({
      mode: 'short',
      isRunning: false,
      timeLeft: 300,
      pomodorosCompleted: 1,
      history: { [day]: { pomodoro: 1, short: 0, long: 0 } },
    });
    expect(extendFinishedFocus()).toBe(true);
    await Promise.resolve();
    let state = useTimeStore.getState();
    expect(state.mode).toBe('pomodoro');
    expect(state.isRunning).toBe(true);
    expect(state.timeLeft).toBe(300);

    // The extension ends.
    await useTimeStore.getState().syncWithWallClock((state.sessionEndAt ?? 0) + 10);
    await new Promise((resolve) => setTimeout(resolve, 5));
    state = useTimeStore.getState();
    expect(state.pomodorosCompleted).toBe(1);
    expect(state.history[day].pomodoro).toBe(1);
    expect(state.mode).toBe('short');
  });

  it('manual update check notifies when up to date', async () => {
    checkForUpdates.mockResolvedValueOnce('up-to-date');
    await handleManualUpdateCheck();
    const call = invoked('show_notification').at(-1);
    expect(call?.[1]).toEqual({ title: 'PomoZen is up to date', body: 'You have the latest version (v1.4.0).' });
  });

  it('manual update check shows the window when an update exists', async () => {
    checkForUpdates.mockResolvedValueOnce('available');
    await handleManualUpdateCheck();
    expect(invoked('desktop_action').at(-1)?.[1]).toEqual({ action: 'window:show' });
  });
});

describe('detectJustUpdated', () => {
  beforeEach(() => localStorage.clear());

  it('shows nothing on a fresh install, then once per new version', () => {
    expect(detectJustUpdated('1.5.0')).toBeNull();
    expect(detectJustUpdated('1.5.0')).toBeNull();
    expect(detectJustUpdated('1.6.0')).toBe('1.6.0');
    expect(detectJustUpdated('1.6.0')).toBeNull();
  });

  it('treats an install that predates the feature as updated', () => {
    localStorage.setItem('pomo-time-storage', '{}');
    expect(detectJustUpdated('1.5.0')).toBe('1.5.0');
    expect(localStorage.getItem(LAST_SEEN_VERSION_KEY)).toBe('1.5.0');
  });
});
