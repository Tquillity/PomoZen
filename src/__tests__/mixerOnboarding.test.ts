import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../services/worker.service', () => {
  const worker = { start: vi.fn(() => Promise.resolve()), pause: vi.fn(), reset: vi.fn() };
  return { getWorker: vi.fn(() => worker), terminateWorker: vi.fn(), onWorkerError: vi.fn() };
});

const loadSettings = async () => {
  vi.resetModules();
  return (await import('../store/useSettingsStore')).useSettingsStore;
};

const persist = (state: Record<string, unknown>, version: number) =>
  localStorage.setItem('pomo-settings-storage', JSON.stringify({ state, version }));

describe('sound mixer migration', () => {
  beforeEach(() => localStorage.clear());

  it('turns the single zenTrack / zenVolume into the first mixer layer', async () => {
    persist({ zenTrack: 'forest', zenVolume: 0.3, zenModeEnabled: true }, 6);
    const store = await loadSettings();
    const state = store.getState();
    expect(state.zenLayers).toEqual([{ track: 'forest', volume: 0.3 }]);
    expect(state.zenTrack).toBe('forest');
    expect(state.zenVolume).toBe(0.3);
  });

  it('salvages an invalid layer list without losing the other settings', async () => {
    persist({ zenTrack: 'rain', zenVolume: 0.4, zenLayers: [{ track: 'nope', volume: 9 }], soundEnabled: false }, 7);
    const store = await loadSettings();
    expect(store.getState().zenLayers).toEqual([{ track: 'rain', volume: 0.4 }]);
    expect(store.getState().soundEnabled).toBe(false);
  });

  it('layers up to three distinct tracks and mirrors the first into zenTrack', async () => {
    const store = await loadSettings();
    const s = store.getState();
    s.addZenLayer('brown_noise');
    s.addZenLayer('brown_noise');
    s.addZenLayer('pink_noise');
    s.addZenLayer('forest');
    expect(store.getState().zenLayers.map((l) => l.track)).toEqual(['rain', 'brown_noise', 'pink_noise']);

    store.getState().updateZenLayer(1, { volume: 0.2 });
    store.getState().removeZenLayer(0);
    expect(store.getState().zenLayers).toEqual([
      { track: 'brown_noise', volume: 0.2 },
      { track: 'pink_noise', volume: 0.5 },
    ]);
    expect(store.getState().zenTrack).toBe('brown_noise');
    expect(store.getState().zenVolume).toBe(0.2);
  });

  it('keeps the first layer in step when an old backup sets zenTrack directly', async () => {
    const store = await loadSettings();
    store.setState({ zenTrack: 'white_noise', zenVolume: 0.7 });
    expect(store.getState().zenLayers[0]).toEqual({ track: 'white_noise', volume: 0.7 });
  });
});

describe('onboarding gating', () => {
  beforeEach(() => localStorage.clear());

  it('shows onboarding to brand-new users', async () => {
    const store = await loadSettings();
    expect(store.getState().onboarded).toBe(false);
  });

  it('skips onboarding for existing users with persisted settings', async () => {
    persist({ dailyGoalPomodoros: 5 }, 6);
    const store = await loadSettings();
    expect(store.getState().onboarded).toBe(true);
    expect(store.getState().dailyGoalPomodoros).toBe(5);
  });

  it('remembers a dismissal and applies onboarding choices', async () => {
    const store = await loadSettings();
    const { applyOnboardingChoices } = await import('../services/onboarding.service');
    const { useTimeStore } = await import('../store/useTimeStore');
    applyOnboardingChoices({ rhythm: 'deep', dailyGoal: 6, sound: 'brown_noise', ticking: true });

    const state = store.getState();
    expect(state.onboarded).toBe(true);
    expect(state.durations).toEqual({ pomodoro: 50, short: 10, long: 30 });
    expect(state.dailyGoalPomodoros).toBe(6);
    expect(state.zenModeEnabled).toBe(true);
    expect(state.zenLayers[0].track).toBe('brown_noise');
    expect(state.tickingEnabled).toBe(true);
    expect(useTimeStore.getState().timeLeft).toBe(50 * 60);

    const reloaded = await loadSettings();
    expect(reloaded.getState().onboarded).toBe(true);
  });
});
