import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useTimeStore, WORKER_ERROR_MESSAGE, WORKER_START_TIMEOUT_MS } from '../store/useTimeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTaskStore } from '../store/useTaskStore';
import { events } from '../services/event.service';
import { getWorker, terminateWorker } from '../services/worker.service';
import { format } from 'date-fns';

/** `timer:complete` emissions only (session-log events are emitted too). */
const timerCompleteCalls = () =>
  vi.mocked(events.emit).mock.calls.filter(([name]) => name === 'timer:complete');

// Mock dependencies
vi.mock('../services/worker.service', () => ({
  getWorker: vi.fn(),
  terminateWorker: vi.fn(),
  onWorkerError: vi.fn(),
}));

vi.mock('../services/event.service', () => ({
  events: {
    emit: vi.fn()
  }
}));

vi.mock('../store/useSettingsStore', () => ({
  useSettingsStore: {
    getState: vi.fn(),
    subscribe: vi.fn()
  }
}));

vi.mock('../store/useTaskStore', () => ({
  useTaskStore: {
    getState: vi.fn()
  }
}));

/** A running session whose end time has just passed. */
const ENDED_SESSION = () => ({ isRunning: true, sessionEndAt: Date.now() - 1 });

describe('useTimeStore', () => {
  const mockWorker = {
    start: vi.fn(),
    pause: vi.fn(),
    reset: vi.fn()
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useTimeStore.setState({
      timeLeft: 1500, // 25 minutes
      isRunning: false,
      mode: 'pomodoro',
      pomodorosCompleted: 0,
      history: {},
      sessionEndAt: null,
      sessionToken: 0,
      workerError: null,
    });
    
    // Mock settings store
    (useSettingsStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
      durations: { pomodoro: 25, short: 5, long: 15 },
      autoStartBreaks: false,
      autoStartPomodoros: false,
    });
    
    // Mock task store
    (useTaskStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
      activeTaskId: null,
      updateActPomo: vi.fn()
    });
    
    // Mock worker
    (getWorker as ReturnType<typeof vi.fn>).mockReturnValue(mockWorker);
  });

  describe('initial state', () => {
    it('should initialize with default values', () => {
      const state = useTimeStore.getState();
      expect(state.mode).toBe('pomodoro');
      expect(state.isRunning).toBe(false);
      expect(state.pomodorosCompleted).toBe(0);
      expect(state.history).toEqual({});
    });
  });

  describe('startTimer', () => {
    it('should start the timer when not running', async () => {
      const { startTimer } = useTimeStore.getState();
      await startTimer();
      
      expect(useTimeStore.getState().isRunning).toBe(true);
      expect(useTimeStore.getState().sessionEndAt).not.toBeNull();
      expect(getWorker().start).toHaveBeenCalled();
    });

    it('should not start if already running', async () => {
      useTimeStore.setState({ isRunning: true });
      const { startTimer } = useTimeStore.getState();
      await startTimer();
      
      expect(getWorker().start).not.toHaveBeenCalled();
    });
  });

  describe('pauseTimer', () => {
    it('should pause the timer', () => {
      useTimeStore.setState({ isRunning: true, sessionEndAt: Date.now() + 42_500 });
      const { pauseTimer } = useTimeStore.getState();
      pauseTimer();
      
      expect(useTimeStore.getState().timeLeft).toBe(43);
      expect(useTimeStore.getState().isRunning).toBe(false);
      expect(useTimeStore.getState().sessionEndAt).toBeNull();
      expect(getWorker().pause).toHaveBeenCalled();
    });
  });

  describe('resetTimer', () => {
    it('should reset timer to initial duration', () => {
      useTimeStore.setState({ timeLeft: 100, isRunning: true, sessionEndAt: 999 });
      const { resetTimer } = useTimeStore.getState();
      resetTimer();
      
      const state = useTimeStore.getState();
      expect(state.timeLeft).toBe(1500); // 25 minutes
      expect(state.isRunning).toBe(false);
      expect(state.sessionEndAt).toBeNull();
      expect(getWorker().reset).toHaveBeenCalled();
    });
  });

  describe('setMode', () => {
    it('should change mode and reset timer', () => {
      const { setMode } = useTimeStore.getState();
      setMode('short');
      
      const state = useTimeStore.getState();
      expect(state.mode).toBe('short');
      expect(state.timeLeft).toBe(300); // 5 minutes
      expect(state.isRunning).toBe(false);
      expect(state.sessionEndAt).toBeNull();
      expect(getWorker().reset).toHaveBeenCalled();
    });
  });

  describe('switchModeWithSkip', () => {
    it('should count a skipped pomodoro toward the cycle', () => {
      useTimeStore.setState({ mode: 'pomodoro', pomodorosCompleted: 2, timeLeft: 900 });

      const { switchModeWithSkip } = useTimeStore.getState();
      switchModeWithSkip('long');

      const state = useTimeStore.getState();
      expect(state.mode).toBe('long');
      expect(state.pomodorosCompleted).toBe(3);
      expect(state.timeLeft).toBe(900);
      expect(getWorker().reset).toHaveBeenCalled();
    });

    it('should not count skipped breaks as completed pomodoros', () => {
      useTimeStore.setState({ mode: 'short', pomodorosCompleted: 2, timeLeft: 120 });

      const { switchModeWithSkip } = useTimeStore.getState();
      switchModeWithSkip('pomodoro');

      const state = useTimeStore.getState();
      expect(state.mode).toBe('pomodoro');
      expect(state.pomodorosCompleted).toBe(2);
      expect(state.timeLeft).toBe(1500);
      expect(state.sessionEndAt).toBeNull();
    });
  });

  describe('resetCycle', () => {
    it('should reset pomodorosCompleted to 0 and return to pomodoro mode', () => {
      useTimeStore.setState({
        mode: 'short',
        pomodorosCompleted: 3,
        timeLeft: 120,
        isRunning: true,
        sessionEndAt: 99999,
      });

      const { resetCycle } = useTimeStore.getState();
      resetCycle();

      const state = useTimeStore.getState();
      expect(state.pomodorosCompleted).toBe(0);
      expect(state.mode).toBe('pomodoro');
      expect(state.timeLeft).toBe(1500);
      expect(state.isRunning).toBe(false);
      expect(state.sessionEndAt).toBeNull();
      expect(getWorker().reset).toHaveBeenCalled();
    });
  });

  describe('tick', () => {
    it('should decrement timeLeft when > 1', () => {
      useTimeStore.setState({ timeLeft: 10, isRunning: true, sessionEndAt: Date.now() + 9_000 });
      const { tick } = useTimeStore.getState();
      tick();
      
      expect(useTimeStore.getState().timeLeft).toBe(9);
    });

    it('should complete timer when timeLeft reaches 1', () => {
      useTimeStore.setState({ ...ENDED_SESSION(), timeLeft: 1, mode: 'pomodoro' });
      const { tick } = useTimeStore.getState();
      
      tick();
      
      // On completion we briefly hit 0, then immediately transition to next mode/duration.
      expect(useTimeStore.getState().mode).toBe('short');
      expect(useTimeStore.getState().timeLeft).toBe(300);
      expect(events.emit).toHaveBeenCalledWith('timer:complete', 'pomodoro');
    });

    it('should update history on completion', () => {
      const today = format(new Date(), 'yyyy-MM-dd');
      useTimeStore.setState({ ...ENDED_SESSION(), timeLeft: 1, mode: 'pomodoro', history: {} });
      const { tick } = useTimeStore.getState();
      
      tick();
      
      const history = useTimeStore.getState().history;
      expect(history[today]?.pomodoro).toBe(1);
    });

    it('should switch to short break after pomodoro', () => {
      useTimeStore.setState({ 
        ...ENDED_SESSION(),
        timeLeft: 1, 
        mode: 'pomodoro', 
        pomodorosCompleted: 0 
      });
      const { tick } = useTimeStore.getState();
      
      tick();
      
      const state = useTimeStore.getState();
      expect(state.mode).toBe('short');
      expect(state.pomodorosCompleted).toBe(1);
    });

    it('should switch to long break after 4 pomodoros', () => {
      useTimeStore.setState({ 
        ...ENDED_SESSION(),
        timeLeft: 1, 
        mode: 'pomodoro', 
        pomodorosCompleted: 3 
      });
      const { tick } = useTimeStore.getState();
      
      tick();
      
      const state = useTimeStore.getState();
      expect(state.mode).toBe('long');
      expect(state.pomodorosCompleted).toBe(4);
    });

    it('uses the configured long-break interval when auto-advancing', () => {
      (useSettingsStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
        durations: { pomodoro: 25, short: 5, long: 15 },
        autoStartBreaks: false,
        autoStartPomodoros: false,
        longBreakInterval: 2,
      });
      useTimeStore.setState({
        ...ENDED_SESSION(),
        timeLeft: 1,
        mode: 'pomodoro',
        pomodorosCompleted: 1
      });

      useTimeStore.getState().tick();

      const state = useTimeStore.getState();
      expect(state.mode).toBe('long');
      expect(state.pomodorosCompleted).toBe(2);
    });

    it('should switch back to pomodoro after break', () => {
      useTimeStore.setState({ ...ENDED_SESSION(), timeLeft: 1, mode: 'short' });
      const { tick } = useTimeStore.getState();
      
      tick();
      
      expect(useTimeStore.getState().mode).toBe('pomodoro');
    });

    it('should auto-start breaks if enabled', async () => {
      (useSettingsStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
        durations: { pomodoro: 25, short: 5, long: 15 },
        autoStartBreaks: true,
        autoStartPomodoros: false,
      });
      
      useTimeStore.setState({ ...ENDED_SESSION(), timeLeft: 1, mode: 'pomodoro' });
      const { tick } = useTimeStore.getState();
      
      tick();
      
      // Auto-start should trigger (check that start was called on worker)
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(mockWorker.start).toHaveBeenCalled();
    });

    it('should auto-start pomodoros if enabled', async () => {
      (useSettingsStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
        durations: { pomodoro: 25, short: 5, long: 15 },
        autoStartBreaks: false,
        autoStartPomodoros: true,
      });

      useTimeStore.setState({ ...ENDED_SESSION(), timeLeft: 1, mode: 'short' });
      const { tick } = useTimeStore.getState();

      tick();

      await new Promise(resolve => setTimeout(resolve, 10));
      expect(mockWorker.start).toHaveBeenCalled();
    });
  });

  describe('syncWithWallClock', () => {
    it('should sync an active running session to current time', async () => {
      useTimeStore.setState({
        isRunning: true,
        timeLeft: 1500,
        sessionEndAt: 10_000,
      });

      const { syncWithWallClock } = useTimeStore.getState();
      await syncWithWallClock(7_500);

      expect(useTimeStore.getState().timeLeft).toBe(3);
      expect(mockWorker.start).toHaveBeenCalled();
    });

    it('should recover into an auto-started break when work elapsed in the background', async () => {
      (useSettingsStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
        durations: { pomodoro: 1, short: 1, long: 1 },
        autoStartBreaks: true,
        autoStartPomodoros: false,
      });

      useTimeStore.setState({
        isRunning: true,
        mode: 'pomodoro',
        timeLeft: 10,
        pomodorosCompleted: 0,
        history: {},
        sessionEndAt: 1_000,
      });

      const { syncWithWallClock } = useTimeStore.getState();
      await syncWithWallClock(2_000);

      const state = useTimeStore.getState();
      expect(state.mode).toBe('short');
      expect(state.isRunning).toBe(true);
      expect(state.pomodorosCompleted).toBe(1);
      expect(state.timeLeft).toBe(59);
      expect(state.sessionEndAt).toBe(61_000);
    });

    it('should stop on the next session when auto-start is disabled', async () => {
      (useSettingsStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
        durations: { pomodoro: 1, short: 1, long: 1 },
        autoStartBreaks: false,
        autoStartPomodoros: false,
      });

      useTimeStore.setState({
        isRunning: true,
        mode: 'pomodoro',
        timeLeft: 10,
        pomodorosCompleted: 0,
        history: {},
        sessionEndAt: 1_000,
      });

      const { syncWithWallClock } = useTimeStore.getState();
      await syncWithWallClock(2_000);

      const state = useTimeStore.getState();
      expect(state.mode).toBe('short');
      expect(state.isRunning).toBe(false);
      expect(state.timeLeft).toBe(60);
      expect(state.sessionEndAt).toBeNull();
    });
  });

  describe('single source of truth for time', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('ignores ticks while not running (stale tick after pause)', () => {
      useTimeStore.setState({ isRunning: true, sessionEndAt: Date.now() + 600_000, timeLeft: 600 });
      useTimeStore.getState().pauseTimer();
      const paused = useTimeStore.getState().timeLeft;

      useTimeStore.getState().tick();
      useTimeStore.getState().tick(0);

      expect(useTimeStore.getState().timeLeft).toBe(paused);
      expect(timerCompleteCalls()).toHaveLength(0);
    });

    it('ignores a stale tick after reset', () => {
      useTimeStore.setState({ isRunning: true, sessionEndAt: Date.now() - 1, timeLeft: 1 });
      useTimeStore.getState().resetTimer();

      useTimeStore.getState().tick();

      const state = useTimeStore.getState();
      expect(state.mode).toBe('pomodoro');
      expect(state.timeLeft).toBe(1500);
      expect(state.history).toEqual({});
      expect(timerCompleteCalls()).toHaveLength(0);
    });

    it('ignores a tick carrying the token of a previous session', async () => {
      await useTimeStore.getState().startTimer();
      const oldToken = useTimeStore.getState().sessionToken;
      useTimeStore.getState().pauseTimer();
      useTimeStore.setState({ timeLeft: 5 });
      await useTimeStore.getState().startTimer();
      useTimeStore.setState({ sessionEndAt: Date.now() - 1 });

      useTimeStore.getState().tick(oldToken);
      expect(timerCompleteCalls()).toHaveLength(0);

      useTimeStore.getState().tick(useTimeStore.getState().sessionToken);
      expect(events.emit).toHaveBeenCalledWith('timer:complete', 'pomodoro');
    });

    it('passes the current session token to the worker callback', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(1_000_000);
      await useTimeStore.getState().startTimer();
      const callback = mockWorker.start.mock.calls[0][0] as () => void;

      vi.setSystemTime(1_005_000);
      callback();
      expect(useTimeStore.getState().timeLeft).toBe(1495);

      useTimeStore.getState().setMode('short');
      vi.setSystemTime(1_010_000);
      callback();
      expect(useTimeStore.getState().timeLeft).toBe(300);
    });

    it('does not double-count time when a catch-up tick follows a wall-clock sync (sleep race)', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(0);
      useTimeStore.setState({ isRunning: true, timeLeft: 1500, sessionEndAt: 1_500_000 });

      // Laptop sleeps for 10 minutes. On wake, the focus handler syncs first...
      vi.setSystemTime(600_000);
      await useTimeStore.getState().syncWithWallClock();
      expect(useTimeStore.getState().timeLeft).toBe(900);

      // ...then the worker's delayed catch-up tick arrives reporting 600 elapsed seconds.
      useTimeStore.getState().tick();
      expect(useTimeStore.getState().timeLeft).toBe(900);

      vi.setSystemTime(601_000);
      useTimeStore.getState().tick();
      expect(useTimeStore.getState().timeLeft).toBe(899);
    });

    it('completes exactly once when a sync and a tick both see the ended session', async () => {
      const updateActPomo = vi.fn();
      (useTaskStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
        activeTaskId: 'task-1',
        updateActPomo,
      });
      const today = format(new Date(), 'yyyy-MM-dd');
      useTimeStore.setState({ isRunning: true, timeLeft: 3, sessionEndAt: Date.now() - 1 });

      await useTimeStore.getState().syncWithWallClock();
      useTimeStore.getState().tick();

      const state = useTimeStore.getState();
      expect(state.history[today]?.pomodoro).toBe(1);
      expect(state.pomodorosCompleted).toBe(1);
      expect(updateActPomo).toHaveBeenCalledTimes(1);
      expect(timerCompleteCalls()).toHaveLength(1);
    });
  });

  describe('catch-up completion', () => {
    it('emits timer:complete once, for the most recent completed session', async () => {
      (useSettingsStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
        durations: { pomodoro: 1, short: 1, long: 1 },
        autoStartBreaks: true,
        autoStartPomodoros: true,
      });
      useTimeStore.setState({
        isRunning: true,
        mode: 'pomodoro',
        pomodorosCompleted: 0,
        history: {},
        sessionEndAt: 1_000,
      });

      // pomodoro ends at 1s, short break at 61s, next pomodoro runs until 121s.
      await useTimeStore.getState().syncWithWallClock(90_000);

      const state = useTimeStore.getState();
      expect(state.mode).toBe('pomodoro');
      expect(state.isRunning).toBe(true);
      expect(state.sessionEndAt).toBe(121_000);
      expect(state.timeLeft).toBe(31);
      expect(timerCompleteCalls()).toHaveLength(1);
      expect(events.emit).toHaveBeenCalledWith('timer:complete', 'short');
    });

    it('emits timer:complete when catch-up stops at a session that does not auto-start', async () => {
      useTimeStore.setState({ isRunning: true, mode: 'pomodoro', sessionEndAt: 1_000 });

      await useTimeStore.getState().syncWithWallClock(5_000);

      expect(useTimeStore.getState().isRunning).toBe(false);
      expect(timerCompleteCalls()).toHaveLength(1);
      expect(events.emit).toHaveBeenCalledWith('timer:complete', 'pomodoro');
      expect(mockWorker.reset).toHaveBeenCalled();
    });

    it('applies task pomodoros once per completed focus session', async () => {
      const updateActPomo = vi.fn();
      (useTaskStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
        activeTaskId: 'task-1',
        updateActPomo,
      });
      (useSettingsStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
        durations: { pomodoro: 1, short: 1, long: 1 },
        autoStartBreaks: true,
        autoStartPomodoros: true,
      });
      useTimeStore.setState({ isRunning: true, mode: 'pomodoro', sessionEndAt: 1_000 });

      // Two focus sessions (ending at 1s and 121s) and two breaks completed.
      await useTimeStore.getState().syncWithWallClock(200_000);

      expect(updateActPomo).toHaveBeenCalledTimes(2);
      expect(useTimeStore.getState().pomodorosCompleted).toBe(2);
    });
  });

  describe('sleep cap', () => {
    const autoStartAll = (extra: Record<string, unknown> = {}) =>
      (useSettingsStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
        durations: { pomodoro: 1, short: 1, long: 1 },
        autoStartBreaks: true,
        autoStartPomodoros: true,
        longBreakInterval: 4,
        ...extra,
      });

    it('stops after the session that was running when away longer than a full cycle', async () => {
      autoStartAll();
      useTimeStore.setState({ isRunning: true, mode: 'pomodoro', pomodorosCompleted: 0, history: {}, sessionEndAt: 1_000 });

      // A full cycle is 4 + 3 + 1 = 8 minutes; this is 10 hours later.
      await useTimeStore.getState().syncWithWallClock(1_000 + 10 * 60 * 60 * 1000);

      const state = useTimeStore.getState();
      expect(state.pomodorosCompleted).toBe(1);
      expect(state.mode).toBe('short');
      expect(state.isRunning).toBe(false);
      expect(state.sessionEndAt).toBeNull();
      expect(state.timeLeft).toBe(60);
      const day = format(new Date(1_000), 'yyyy-MM-dd');
      expect(state.history[day]).toEqual({ pomodoro: 1, short: 0, long: 0 });
      const completed = vi.mocked(events.emit).mock.calls.filter(([name]) => name === 'session:completed');
      expect(completed.map(([, data]) => data)).toEqual([
        { mode: 'pomodoro', endedAt: 1_000, nextMode: 'short', continues: false },
      ]);
      expect(timerCompleteCalls()).toHaveLength(1);
    });

    it('does not start overflow for away time', async () => {
      autoStartAll({ overflowEnabled: true });
      useTimeStore.setState({ isRunning: true, mode: 'pomodoro', pomodorosCompleted: 0, history: {}, sessionEndAt: 1_000 });

      await useTimeStore.getState().syncWithWallClock(1_000 + 9 * 60 * 1000);

      const state = useTimeStore.getState();
      expect(state.overflowStartedAt ?? null).toBeNull();
      expect(state.mode).toBe('short');
      expect(state.isRunning).toBe(false);
      expect(state.pomodorosCompleted).toBe(1);
    });

    it('still catches up normally within one cycle', async () => {
      autoStartAll();
      useTimeStore.setState({ isRunning: true, mode: 'pomodoro', pomodorosCompleted: 0, history: {}, sessionEndAt: 1_000 });

      // 7 minutes overdue (< 8 minute cycle): keeps auto-advancing.
      await useTimeStore.getState().syncWithWallClock(1_000 + 7 * 60 * 1000);

      const state = useTimeStore.getState();
      expect(state.isRunning).toBe(true);
      expect(state.pomodorosCompleted).toBe(4);
    });
  });

  describe('duration change policy', () => {
    const previous = { pomodoro: 25, short: 5, long: 15 };

    it('applies immediately when idle in that mode', () => {
      useTimeStore.getState().applyDurationChange(previous, { ...previous, pomodoro: 30 });
      expect(useTimeStore.getState().timeLeft).toBe(1800);
    });

    it('does not touch a running session', () => {
      const sessionEndAt = Date.now() + 600_000;
      useTimeStore.setState({ isRunning: true, timeLeft: 600, sessionEndAt });

      useTimeStore.getState().applyDurationChange(previous, { ...previous, pomodoro: 30 });

      const state = useTimeStore.getState();
      expect(state.isRunning).toBe(true);
      expect(state.timeLeft).toBe(600);
      expect(state.sessionEndAt).toBe(sessionEndAt);
      expect(mockWorker.reset).not.toHaveBeenCalled();
    });

    it('keeps the remaining time of a paused session', () => {
      useTimeStore.setState({ timeLeft: 700 });
      useTimeStore.getState().applyDurationChange(previous, { ...previous, pomodoro: 30 });
      expect(useTimeStore.getState().timeLeft).toBe(700);
    });

    it('ignores changes to other modes', () => {
      useTimeStore.getState().applyDurationChange(previous, { ...previous, short: 10 });
      expect(useTimeStore.getState().timeLeft).toBe(1500);
    });
  });

  describe('worker failure', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('shows an error after the worker does not acknowledge start, keeping the session', async () => {
      vi.useFakeTimers();
      mockWorker.start.mockImplementation(() => new Promise(() => {}));

      const pending = useTimeStore.getState().startTimer();
      await vi.advanceTimersByTimeAsync(WORKER_START_TIMEOUT_MS * 2 + 10);
      await pending;

      const state = useTimeStore.getState();
      expect(terminateWorker).toHaveBeenCalledTimes(2);
      expect(mockWorker.start).toHaveBeenCalledTimes(2);
      expect(state.workerError).toBe(WORKER_ERROR_MESSAGE);
      expect(state.isRunning).toBe(true);
      expect(state.sessionEndAt).not.toBeNull();
      mockWorker.start.mockReset();
    });

    it('recovers on the automatic recreation attempt', async () => {
      mockWorker.start
        .mockImplementationOnce(() => Promise.reject(new Error('dead')))
        .mockImplementationOnce(() => Promise.resolve());

      await useTimeStore.getState().startTimer();

      expect(useTimeStore.getState().workerError).toBeNull();
      expect(useTimeStore.getState().isRunning).toBe(true);
      mockWorker.start.mockReset();
    });

    it('retryWorker recreates the worker and resumes from sessionEndAt', async () => {
      useTimeStore.setState({
        isRunning: true,
        sessionEndAt: Date.now() + 120_000,
        timeLeft: 999,
        workerError: WORKER_ERROR_MESSAGE,
      });

      await useTimeStore.getState().retryWorker();

      const state = useTimeStore.getState();
      expect(terminateWorker).toHaveBeenCalled();
      expect(mockWorker.start).toHaveBeenCalled();
      expect(state.workerError).toBeNull();
      expect(state.timeLeft).toBe(120);
    });

    it('does not throw when the worker cannot be created on pause', () => {
      (getWorker as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error('no worker');
      });
      useTimeStore.setState({ isRunning: true, sessionEndAt: Date.now() + 10_000 });

      expect(() => useTimeStore.getState().pauseTimer()).not.toThrow();
      expect(useTimeStore.getState().isRunning).toBe(false);
      (getWorker as ReturnType<typeof vi.fn>).mockReset();
    });
  });
  describe('session log events', () => {
    it('emits one session:completed per caught-up session, with the next mode', async () => {
      (useSettingsStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
        durations: { pomodoro: 1, short: 1, long: 1 },
        autoStartBreaks: true,
        autoStartPomodoros: true,
      });
      useTimeStore.setState({ isRunning: true, mode: 'pomodoro', sessionEndAt: 1_000 });

      await useTimeStore.getState().syncWithWallClock(90_000);

      const completed = vi.mocked(events.emit).mock.calls.filter(([name]) => name === 'session:completed');
      expect(completed.map(([, data]) => data)).toEqual([
        { mode: 'pomodoro', endedAt: 1_000, nextMode: 'short', continues: true },
        { mode: 'short', endedAt: 61_000, nextMode: 'pomodoro', continues: true },
      ]);
    });

    it('marks the last completion as not continuing when the next session does not auto-start', async () => {
      useTimeStore.setState({ isRunning: true, mode: 'pomodoro', sessionEndAt: 1_000 });
      await useTimeStore.getState().syncWithWallClock(5_000);
      expect(events.emit).toHaveBeenCalledWith('session:completed', {
        mode: 'pomodoro', endedAt: 1_000, nextMode: 'short', continues: false,
      });
    });

    it('emits session:started, session:paused and session:stopped', async () => {
      await useTimeStore.getState().startTimer();
      expect(events.emit).toHaveBeenCalledWith('session:started', expect.objectContaining({ mode: 'pomodoro' }));
      useTimeStore.getState().pauseTimer();
      expect(events.emit).toHaveBeenCalledWith('session:paused', expect.objectContaining({ at: expect.any(Number) }));
      useTimeStore.getState().resetTimer();
      expect(events.emit).toHaveBeenCalledWith('session:stopped', expect.objectContaining({ mode: 'pomodoro', outcome: 'abandoned' }));
      useTimeStore.getState().switchModeWithSkip('short');
      expect(events.emit).toHaveBeenCalledWith('session:stopped', expect.objectContaining({ mode: 'pomodoro', outcome: 'skipped' }));
    });
  });
});
