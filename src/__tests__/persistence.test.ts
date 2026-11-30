import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../services/worker.service', () => {
  const worker = {
    start: vi.fn(() => Promise.resolve()),
    pause: vi.fn(() => Promise.resolve()),
    reset: vi.fn(() => Promise.resolve()),
  };
  return {
    getWorker: vi.fn(() => worker),
    terminateWorker: vi.fn(),
    onWorkerError: vi.fn(),
  };
});

type Stores = {
  useTimeStore: typeof import('../store/useTimeStore').useTimeStore;
  useTaskStore: typeof import('../store/useTaskStore').useTaskStore;
  useSettingsStore: typeof import('../store/useSettingsStore').useSettingsStore;
  storage: typeof import('../services/storage.service');
};

/** Import the stores fresh so they hydrate from the current localStorage. */
const loadStores = async (): Promise<Stores> => {
  vi.resetModules();
  const [time, tasks, settings, storage] = await Promise.all([
    import('../store/useTimeStore'),
    import('../store/useTaskStore'),
    import('../store/useSettingsStore'),
    import('../services/storage.service'),
  ]);
  return {
    useTimeStore: time.useTimeStore,
    useTaskStore: tasks.useTaskStore,
    useSettingsStore: settings.useSettingsStore,
    storage,
  };
};

const corruptKeys = (key: string) =>
  Object.keys(localStorage).filter((k) => k.startsWith(`${key}.corrupt-`));

if (!File.prototype.text) {
  File.prototype.text = function (this: File) {
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(this);
    });
  };
}

describe('persisted state', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  describe('migrations', () => {
    it('migrates v1 time state (numeric history) and stops a running session', async () => {
      localStorage.setItem('pomo-time-storage', JSON.stringify({
        version: 1,
        state: {
          mode: 'short',
          pomodorosCompleted: 12,
          timeLeft: 200,
          isRunning: true,
          sessionEndAt: 5,
          history: { '2024-03-01': 4 },
        },
      }));

      const { useTimeStore } = await loadStores();
      const state = useTimeStore.getState();

      expect(state.mode).toBe('short');
      expect(state.pomodorosCompleted).toBe(12);
      expect(state.isRunning).toBe(false);
      expect(state.sessionEndAt).toBeNull();
      expect(state.timeLeft).toBe(200);
      expect(state.history).toEqual({ '2024-03-01': { pomodoro: 4, short: 0, long: 0 } });
      expect(corruptKeys('pomo-time-storage')).toHaveLength(0);
    });

    it('migrates v3 settings with a legacy savedPreset and autoStart', async () => {
      const presetData = {
        durations: { pomodoro: 50, short: 10, long: 20 },
        themeColors: { pomodoro: '#111111', short: '#222222', long: '#333333' },
        zenTrack: 'forest',
        zenVolume: 0.3,
        zenStrategy: 'break_only',
      };
      localStorage.setItem('pomo-settings-storage', JSON.stringify({
        version: 3,
        state: { durations: { pomodoro: 50, short: 10, long: 20 }, autoStart: true, savedPreset: presetData },
      }));

      const { useSettingsStore } = await loadStores();
      const state = useSettingsStore.getState();

      expect(state.durations.pomodoro).toBe(50);
      expect(state.autoStartBreaks).toBe(true);
      expect(state.autoStartPomodoros).toBe(true);
      expect(state.dailyGoalPomodoros).toBe(8);
      expect(state.presets).toEqual([
        {
          id: 'migrated-legacy-preset',
          name: 'My Saved Preset',
          // Flow mode (v7) adds a default flow colour to older presets.
          data: { ...presetData, themeColors: { ...presetData.themeColors, flow: '#5b4a8a' } },
        },
      ]);
      expect(state).not.toHaveProperty('savedPreset');
    });

    it('migrates v0 settings without presets', async () => {
      localStorage.setItem('pomo-settings-storage', JSON.stringify({
        version: 0,
        state: { soundEnabled: false },
      }));

      const { useSettingsStore } = await loadStores();
      expect(useSettingsStore.getState().presets).toEqual([]);
      expect(useSettingsStore.getState().soundEnabled).toBe(false);
    });
  });

  describe('corrupt data', () => {
    it('backs up unparseable JSON before falling back to defaults', async () => {
      localStorage.setItem('pomo-tasks-storage', '{"state":{"tasks":[{"id":');

      const { useTaskStore } = await loadStores();

      expect(useTaskStore.getState().tasks).toEqual([]);
      const keys = corruptKeys('pomo-tasks-storage');
      expect(keys).toHaveLength(1);
      expect(localStorage.getItem(keys[0])).toBe('{"state":{"tasks":[{"id":');
    });

    it('backs up invalid data and salvages the valid parts', async () => {
      const raw = JSON.stringify({
        version: 0,
        state: {
          tasks: [
            { id: 'ok', title: 'Keep me', completed: false, estPomodoros: 2, actPomodoros: 1 },
            { id: 'bad', title: 42 },
          ],
          activeTaskId: 'bad',
        },
      });
      localStorage.setItem('pomo-tasks-storage', raw);

      const { useTaskStore } = await loadStores();
      const state = useTaskStore.getState();

      expect(state.tasks.map((t) => t.id)).toEqual(['ok']);
      expect(state.activeTaskId).toBeNull();
      const keys = corruptKeys('pomo-tasks-storage');
      expect(keys).toHaveLength(1);
      expect(localStorage.getItem(keys[0])).toBe(raw);
    });

    it('drops invalid history entries but keeps valid ones', async () => {
      localStorage.setItem('pomo-time-storage', JSON.stringify({
        version: 3,
        state: {
          mode: 'pomodoro',
          pomodorosCompleted: 3,
          timeLeft: 1500,
          isRunning: false,
          sessionEndAt: null,
          history: {
            '2025-05-01': { pomodoro: 3, short: 2, long: 0 },
            garbage: { pomodoro: 1, short: 0, long: 0 },
          },
        },
      }));

      const { useTimeStore } = await loadStores();

      expect(useTimeStore.getState().history).toEqual({
        '2025-05-01': { pomodoro: 3, short: 2, long: 0 },
      });
      expect(useTimeStore.getState().pomodorosCompleted).toBe(3);
      expect(corruptKeys('pomo-time-storage')).toHaveLength(1);
    });

    it('falls back to default settings for an invalid field only', async () => {
      localStorage.setItem('pomo-settings-storage', JSON.stringify({
        version: 5,
        state: { durations: { pomodoro: 9999, short: 5, long: 15 }, soundEnabled: false },
      }));

      const { useSettingsStore } = await loadStores();

      expect(useSettingsStore.getState().durations).toEqual({ pomodoro: 25, short: 5, long: 15 });
      expect(useSettingsStore.getState().soundEnabled).toBe(false);
      expect(corruptKeys('pomo-settings-storage')).toHaveLength(1);
    });
  });

  describe('time store persistence', () => {
    it('restores a running session after reload, deriving timeLeft from sessionEndAt', async () => {
      localStorage.setItem('pomo-time-storage', JSON.stringify({
        version: 3,
        state: {
          mode: 'pomodoro',
          pomodorosCompleted: 0,
          history: {},
          isRunning: true,
          sessionEndAt: Date.now() + 90_000,
        },
      }));

      const { useTimeStore } = await loadStores();
      const state = useTimeStore.getState();

      expect(state.isRunning).toBe(true);
      expect(state.timeLeft).toBe(90);
    });

    it('does not rewrite storage on every tick while running', async () => {
      const { useTimeStore } = await loadStores();
      await useTimeStore.getState().startTimer();

      const setItem = vi.spyOn(Storage.prototype, 'setItem');
      useTimeStore.setState({ timeLeft: 1400 });
      useTimeStore.setState({ timeLeft: 1399 });
      const tickWrites = setItem.mock.calls.filter(([key]) => key === 'pomo-time-storage').length;
      useTimeStore.setState({ pomodorosCompleted: 1 });
      const totalWrites = setItem.mock.calls.filter(([key]) => key === 'pomo-time-storage').length;
      setItem.mockRestore();

      expect(tickWrites).toBe(0);
      expect(totalWrites).toBe(1);
      const stored = JSON.parse(localStorage.getItem('pomo-time-storage') ?? '{}');
      expect(stored.state.isRunning).toBe(true);
      expect(stored.state.sessionEndAt).toEqual(expect.any(Number));
    });

    it('persists timeLeft while paused', async () => {
      const { useTimeStore } = await loadStores();
      useTimeStore.setState({ timeLeft: 321 });
      const stored = JSON.parse(localStorage.getItem('pomo-time-storage') ?? '{}');
      expect(stored.state.timeLeft).toBe(321);
    });
  });

  describe('duration changes from settings', () => {
    it('updates an idle timer but never resets a running one', async () => {
      const { useTimeStore, useSettingsStore } = await loadStores();

      useSettingsStore.getState().updateDuration('pomodoro', 30);
      expect(useTimeStore.getState().timeLeft).toBe(1800);

      await useTimeStore.getState().startTimer();
      const { sessionEndAt } = useTimeStore.getState();
      useSettingsStore.getState().updateDuration('pomodoro', 40);

      expect(useTimeStore.getState().isRunning).toBe(true);
      expect(useTimeStore.getState().sessionEndAt).toBe(sessionEndAt);

      useTimeStore.getState().resetTimer();
      expect(useTimeStore.getState().timeLeft).toBe(2400);
    });
  });

  describe('export / import round-trip', () => {
    it('restores exactly what was exported', async () => {
      const { useTimeStore, useTaskStore, useSettingsStore, storage } = await loadStores();

      useTaskStore.getState().addTask('Write report', 3);
      const taskId = useTaskStore.getState().tasks[0].id;
      useTaskStore.getState().setActiveTask(taskId);
      useSettingsStore.getState().updateDuration('short', 7);
      useSettingsStore.getState().addPreset('Deep work');
      useTimeStore.setState({
        pomodorosCompleted: 15_000,
        history: { '2025-01-02': { pomodoro: 5, short: 4, long: 1 } },
      });

      const snapshot = storage.createBackupSnapshot();
      const file = new File([JSON.stringify(snapshot)], 'backup.json', { type: 'application/json' });

      // Change everything, then import the export.
      useTaskStore.getState().clearTasks();
      useSettingsStore.getState().loadFactoryDefaults();
      useTimeStore.setState({ pomodorosCompleted: 0, history: {} });

      expect(await storage.importData(file)).toBe(true);

      expect(useTaskStore.getState().tasks).toEqual(snapshot.taskStore.tasks);
      expect(useTaskStore.getState().activeTaskId).toBe(taskId);
      expect(useSettingsStore.getState().durations.short).toBe(7);
      expect(useSettingsStore.getState().presets).toEqual(snapshot.settingsStore.presets);
      expect(useTimeStore.getState().pomodorosCompleted).toBe(15_000);
      expect(useTimeStore.getState().history).toEqual(snapshot.timeStore.history);

      // The pre-import state was backed up and is itself importable.
      const backup = JSON.parse(localStorage.getItem(storage.IMPORT_BACKUP_KEY) ?? 'null');
      expect(backup.taskStore.tasks).toEqual([]);
    });

    it('pauses a running session before importing', async () => {
      const { useTimeStore, storage } = await loadStores();
      await useTimeStore.getState().startTimer();
      const file = new File([JSON.stringify(storage.createBackupSnapshot())], 'backup.json');

      expect(await storage.importData(file)).toBe(true);
      expect(useTimeStore.getState().isRunning).toBe(false);
      expect(useTimeStore.getState().sessionEndAt).toBeNull();
    });

    it('collects raw localStorage for every PomoZen key, even corrupt ones', async () => {
      localStorage.setItem('pomo-tasks-storage', '{broken');
      localStorage.setItem('unrelated', 'x');
      const { storage } = await loadStores();

      const raw = storage.collectRawPomozenData();

      expect(Object.keys(raw)).not.toContain('unrelated');
      const corrupt = Object.keys(raw).find((k) => k.startsWith('pomo-tasks-storage.corrupt-'));
      expect(corrupt && raw[corrupt]).toBe('{broken');
    });
  });
});
