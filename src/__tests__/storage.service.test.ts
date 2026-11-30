import { describe, it, expect, vi, beforeEach } from 'vitest';
import { importData, IMPORT_BACKUP_KEY } from '../services/storage.service';
import { useTimeStore } from '../store/useTimeStore';
import { useTaskStore } from '../store/useTaskStore';

// Mock the stores to avoid actual localStorage writes during test
vi.mock('../store/useTimeStore', () => ({
  useTimeStore: {
    getState: vi.fn(),
    setState: vi.fn(),
  }
}));

vi.mock('../store/useTaskStore', () => ({
  useTaskStore: {
    getState: vi.fn(),
    setState: vi.fn(),
  }
}));

vi.mock('../store/useSettingsStore', () => ({
  useSettingsStore: {
    getState: vi.fn(() => ({
      durations: { pomodoro: 25, short: 5, long: 15 }
    })),
    setState: vi.fn(),
  },
  normalizeZenLayers: (layers: unknown[]) => layers,
}));

// Polyfill File.prototype.text which is missing in jsdom
if (!File.prototype.text) {
  File.prototype.text = async function () {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(this);
    });
  };
}

describe('storage.service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects invalid JSON', async () => {
    const badFile = new File(['{ "broken": '], 'backup.json', { type: 'application/json' });
    const result = await importData(badFile);
    expect(result).toBe(false);
  });

  it('rejects valid JSON with missing schema', async () => {
    const badData = JSON.stringify({ random: 'data' });
    const badFile = new File([badData], 'backup.json', { type: 'application/json' });
    const result = await importData(badFile);
    expect(result).toBe(false);
  });

  it('accepts valid backup file, backs up current data and pauses the timer first', async () => {
    const validData = JSON.stringify({
      timeStore: { mode: 'short', pomodorosCompleted: 2, timeLeft: 300, isRunning: false, history: {} },
      taskStore: { tasks: [], activeTaskId: null }
    });
    const goodFile = new File([validData], 'backup.json', { type: 'application/json' });

    const pauseTimer = vi.fn();
    useTimeStore.setState = vi.fn();
    useTaskStore.setState = vi.fn();
    (useTimeStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
      mode: 'pomodoro', pomodorosCompleted: 7, timeLeft: 1500, isRunning: true,
      sessionEndAt: 123, history: { '2025-01-01': { pomodoro: 7, short: 0, long: 0 } },
      pauseTimer
    });
    (useTaskStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({ tasks: [], activeTaskId: null });

    const { useSettingsStore } = await import('../store/useSettingsStore');
    useSettingsStore.getState = vi.fn().mockReturnValue({
      durations: { pomodoro: 25, short: 5, long: 15 }
    });

    const result = await importData(goodFile);

    expect(result).toBe(true);
    expect(confirm).toHaveBeenCalled();
    expect(pauseTimer).toHaveBeenCalled();
    const backup = JSON.parse(localStorage.getItem(IMPORT_BACKUP_KEY) ?? 'null');
    expect(backup.timeStore.pomodorosCompleted).toBe(7);
    expect(useTimeStore.setState).toHaveBeenCalledWith({
      mode: 'short',
      pomodorosCompleted: 2,
      timeLeft: 300,
      isRunning: false,
      history: {},
      sessionEndAt: null,
      countUpSeconds: 0,
      flowStartedAt: null,
      overflowStartedAt: null,
      breakReturnsToFlow: false,
      flowBreakProposal: null,
    });
  });

  it('keeps existing presets when the backup has none', async () => {
    const existing = [{ id: 'p1', name: 'Deep' }];
    const file = new File([JSON.stringify({
      timeStore: { mode: 'pomodoro', pomodorosCompleted: 0, timeLeft: 1500, isRunning: false, history: {} },
      taskStore: { tasks: [], activeTaskId: null },
      settingsStore: { durations: { pomodoro: 25, short: 5, long: 15 } },
    })], 'backup.json', { type: 'application/json' });
    (useTimeStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
      mode: 'pomodoro', pomodorosCompleted: 0, timeLeft: 1500, isRunning: false, history: {}, pauseTimer: vi.fn(),
    });
    (useTaskStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({ tasks: [], activeTaskId: null });
    const { useSettingsStore } = await import('../store/useSettingsStore');
    useSettingsStore.getState = vi.fn().mockReturnValue({
      durations: { pomodoro: 25, short: 5, long: 15 },
      zenTrack: 'rain',
      zenVolume: 0.5,
      presets: existing,
    });
    useSettingsStore.setState = vi.fn();

    expect(await importData(file)).toBe(true);
    expect(useSettingsStore.setState).toHaveBeenCalledWith(expect.objectContaining({ presets: existing }));
  });

  it('does nothing when the user cancels the confirmation', async () => {
    (confirm as ReturnType<typeof vi.fn>).mockReturnValueOnce(false);
    useTimeStore.setState = vi.fn();
    const file = new File([JSON.stringify({
      timeStore: { mode: 'short', pomodorosCompleted: 2 },
      taskStore: { tasks: [] }
    })], 'backup.json');

    expect(await importData(file)).toBe(false);
    expect(useTimeStore.setState).not.toHaveBeenCalled();
  });

  it("accepts long-time users' large counts", async () => {
    const pauseTimer = vi.fn();
    (useTimeStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({ history: {}, pauseTimer });
    (useTaskStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({ tasks: [], activeTaskId: null });
    const file = new File([JSON.stringify({
      timeStore: { mode: 'pomodoro', pomodorosCompleted: 25_000, history: {} },
      taskStore: { tasks: [{ id: 'a', title: 'Thesis', completed: false, estPomodoros: 4, actPomodoros: 5_000 }] }
    })], 'backup.json');

    expect(await importData(file)).toBe(true);
  });

  it('rejects history keys that are not YYYY-MM-DD dates', async () => {
    useTimeStore.setState = vi.fn();
    const file = new File([JSON.stringify({
      timeStore: { mode: 'pomodoro', pomodorosCompleted: 1, history: { 'not-a-date': { pomodoro: 1, short: 0, long: 0 } } },
      taskStore: { tasks: [] }
    })], 'backup.json');

    expect(await importData(file)).toBe(false);
    expect(useTimeStore.setState).not.toHaveBeenCalled();
  });
});
