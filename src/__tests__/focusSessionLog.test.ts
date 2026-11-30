import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../services/worker.service', () => {
  const worker = { start: vi.fn(() => Promise.resolve()), pause: vi.fn(), reset: vi.fn() };
  return { getWorker: vi.fn(() => worker), terminateWorker: vi.fn(), onWorkerError: vi.fn() };
});

const T0 = new Date('2026-03-02T09:00:00').getTime();

const load = async () => {
  vi.resetModules();
  const [time, settings, sessions, events] = await Promise.all([
    import('../store/useTimeStore'),
    import('../store/useSettingsStore'),
    import('../store/useSessionStore'),
    import('../services/event.service'),
  ]);
  return {
    useTimeStore: time.useTimeStore,
    OVERFLOW_CAP_MS: time.OVERFLOW_CAP_MS,
    FLOW_CAP_MS: time.FLOW_CAP_MS,
    useSettingsStore: settings.useSettingsStore,
    useSessionStore: sessions.useSessionStore,
    events: events.events,
  };
};

describe('focus features in the session log', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => vi.useRealTimers());

  it('logs a Flow session with its real (pause-free) seconds as completed focus', async () => {
    const { useTimeStore, useSessionStore } = await load();
    useTimeStore.getState().setMode('flow');
    await useTimeStore.getState().startTimer();
    vi.setSystemTime(T0 + 20 * 60_000);
    useTimeStore.getState().pauseTimer();
    vi.setSystemTime(T0 + 50 * 60_000);
    await useTimeStore.getState().startTimer();
    vi.setSystemTime(T0 + 60 * 60_000);
    useTimeStore.getState().stopFlow();

    const sessions = useSessionStore.getState().sessions;
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ mode: 'flow', durationSec: 30 * 60, outcome: 'completed', start: T0 });
    expect(useTimeStore.getState().flowBreakProposal).toBe(6);
  });

  it('logs an overflowing pomodoro once, including the extra time', async () => {
    const { useTimeStore, useSettingsStore, useSessionStore } = await load();
    useSettingsStore.setState({ overflowEnabled: true });
    await useTimeStore.getState().startTimer();
    vi.setSystemTime(T0 + 25 * 60_000);
    useTimeStore.getState().tick();
    expect(useSessionStore.getState().sessions).toHaveLength(0);

    vi.setSystemTime(T0 + 28 * 60_000 + 12_000);
    useTimeStore.getState().finishOverflow();
    const sessions = useSessionStore.getState().sessions;
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ mode: 'pomodoro', durationSec: 25 * 60 + 192, outcome: 'completed' });
  });

  it('switching away from an overflowing pomodoro completes it rather than abandoning it', async () => {
    const { useTimeStore, useSettingsStore, useSessionStore } = await load();
    useSettingsStore.setState({ overflowEnabled: true });
    await useTimeStore.getState().startTimer();
    vi.setSystemTime(T0 + 26 * 60_000);
    useTimeStore.getState().tick();
    useTimeStore.getState().setMode('long');
    const sessions = useSessionStore.getState().sessions;
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ outcome: 'completed', durationSec: 26 * 60 });
  });

  it('auto-finishes overflow after 2 hours, capped at exactly 2 hours over', async () => {
    const { useTimeStore, useSettingsStore, useSessionStore, events, OVERFLOW_CAP_MS } = await load();
    const finished = vi.fn();
    events.on('timer:overflowFinished', finished);
    useSettingsStore.setState({ overflowEnabled: true });
    await useTimeStore.getState().startTimer();
    const endAt = T0 + 25 * 60_000;
    vi.setSystemTime(endAt);
    useTimeStore.getState().tick();

    vi.setSystemTime(endAt + OVERFLOW_CAP_MS + 5 * 60_000); // e.g. after sleep
    await useTimeStore.getState().syncWithWallClock();

    const state = useTimeStore.getState();
    expect(state.overflowStartedAt).toBeNull();
    expect(state.mode).toBe('short');
    expect(finished).toHaveBeenCalledWith({
      overflowSeconds: 7200,
      focusedSeconds: 1500 + 7200,
      endedAt: endAt + OVERFLOW_CAP_MS,
    });
    expect(useSessionStore.getState().sessions[0]).toMatchObject({ durationSec: 1500 + 7200, end: endAt + OVERFLOW_CAP_MS });
  });

  it('stops a Flow session left running at the 4 hour cap and logs only 4 hours', async () => {
    const { useTimeStore, useSessionStore, FLOW_CAP_MS } = await load();
    useTimeStore.getState().setMode('flow');
    await useTimeStore.getState().startTimer();

    vi.setSystemTime(T0 + 16 * 60 * 60_000); // forgotten overnight
    await useTimeStore.getState().syncWithWallClock();

    const state = useTimeStore.getState();
    expect(state.isRunning).toBe(false);
    expect(state.flowStartedAt).toBeNull();
    const sessions = useSessionStore.getState().sessions;
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ mode: 'flow', durationSec: FLOW_CAP_MS / 1000, end: T0 + FLOW_CAP_MS });
  });

  it('records an abandoned focus session once (session log + timer:abandoned)', async () => {
    const { useTimeStore, useSessionStore, events } = await load();
    const abandoned = vi.fn();
    events.on('timer:abandoned', abandoned);
    await useTimeStore.getState().startTimer();
    vi.setSystemTime(T0 + 10 * 60_000);
    useTimeStore.getState().resetTimer();
    expect(abandoned).toHaveBeenCalledTimes(1);
    const sessions = useSessionStore.getState().sessions;
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ outcome: 'abandoned', durationSec: 600 });
  });

  it('follows the long-break interval when an overflow finishes', async () => {
    const { useTimeStore, useSettingsStore } = await load();
    useSettingsStore.setState({ overflowEnabled: true, longBreakInterval: 2 });
    useTimeStore.setState({ pomodorosCompleted: 1 });
    await useTimeStore.getState().startTimer();
    vi.setSystemTime(T0 + 25 * 60_000);
    useTimeStore.getState().tick();
    useTimeStore.getState().finishOverflow();
    expect(useTimeStore.getState().mode).toBe('long');
  });
});

describe('settings migration across both v7 branches', () => {
  beforeEach(() => localStorage.clear());

  const loadSettings = async (state: Record<string, unknown>, version: number) => {
    localStorage.setItem('pomo-settings-storage', JSON.stringify({ state, version }));
    vi.resetModules();
    return (await import('../store/useSettingsStore')).useSettingsStore.getState();
  };

  it('planner v7 users get mixer layers and skip onboarding, keeping planner values', async () => {
    const s = await loadSettings({ longBreakInterval: 3, intentionPromptEnabled: false, zenTrack: 'forest', zenVolume: 0.2 }, 7);
    expect(s.longBreakInterval).toBe(3);
    expect(s.intentionPromptEnabled).toBe(false);
    expect(s.zenLayers).toEqual([{ track: 'forest', volume: 0.2 }]);
    expect(s.onboarded).toBe(true);
  });

  it('focus-features v7 users keep their layers and onboarding answer and get planner defaults', async () => {
    const s = await loadSettings({
      zenTrack: 'rain', zenVolume: 0.5,
      zenLayers: [{ track: 'rain', volume: 0.5 }, { track: 'pink_noise', volume: 0.3 }],
      onboarded: false, overflowEnabled: true,
    }, 7);
    expect(s.zenLayers).toHaveLength(2);
    expect(s.onboarded).toBe(false);
    expect(s.overflowEnabled).toBe(true);
    expect(s.longBreakInterval).toBe(4);
    expect(s.intentionPromptEnabled).toBe(true);
  });

  it('v6 users get everything', async () => {
    const s = await loadSettings({ zenTrack: 'white_noise', zenVolume: 0.9 }, 6);
    expect(s.zenLayers).toEqual([{ track: 'white_noise', volume: 0.9 }]);
    expect(s.onboarded).toBe(true);
    expect(s.longBreakInterval).toBe(4);
  });
});

describe('insights count Flow as focus', () => {
  it('adds Flow seconds to focus and matches the pomodoro it added to history', async () => {
    const { getDailyTotals } = await import('../utils/sessionInsights');
    const end = new Date('2026-03-02T12:00:00').getTime();
    const totals = getDailyTotals(
      { '2026-03-02': { pomodoro: 1, short: 0, long: 0 } },
      [
        { id: 'a', start: end - 1800_000, end, mode: 'flow', durationSec: 1800, outcome: 'completed' },
        { id: 'b', start: end - 600_000, end, mode: 'flow', durationSec: 600, outcome: 'completed' },
      ],
      { pomodoro: 25, short: 5, long: 15 }
    );
    expect(totals['2026-03-02']).toMatchObject({ focusSec: 2400, focusCount: 1, estimated: false });
  });
});
