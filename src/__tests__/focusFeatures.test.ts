import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { format } from 'date-fns';
import { useTimeStore } from '../store/useTimeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTaskStore } from '../store/useTaskStore';
import { useCommitmentStore } from '../store/useCommitmentStore';
import { events } from '../services/event.service';
import { getWorker } from '../services/worker.service';
import { confirmGiveUp, cancelGiveUp, requestReset, requestSwitch } from '../services/focusActions';
import { flowCountsAsPomodoro, getFlowBreakMinutes, describeOverflow, formatOverflow } from '../utils/focusModes';

vi.mock('../services/worker.service', () => ({
  getWorker: vi.fn(),
  terminateWorker: vi.fn(),
  onWorkerError: vi.fn(),
}));

vi.mock('../services/event.service', () => ({
  events: { emit: vi.fn() },
}));

vi.mock('../store/useSettingsStore', () => ({
  useSettingsStore: { getState: vi.fn(), subscribe: vi.fn() },
}));

vi.mock('../store/useTaskStore', () => ({
  useTaskStore: { getState: vi.fn() },
}));

const T0 = new Date('2026-03-02T10:00:00').getTime();
const emitMock = () => events.emit as ReturnType<typeof vi.fn>;
const emitted = (name: string) => emitMock().mock.calls.filter(([event]) => event === name);
const today = () => format(new Date(Date.now()), 'yyyy-MM-dd');

const settings = (overrides: Record<string, unknown> = {}) => {
  (useSettingsStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
    durations: { pomodoro: 25, short: 5, long: 15 },
    autoStartBreaks: false,
    autoStartPomodoros: false,
    overflowEnabled: false,
    commitmentMode: false,
    ...overrides,
  });
};

describe('focus features', () => {
  const worker = { start: vi.fn(), pause: vi.fn(), reset: vi.fn() };
  const updateActPomo = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    useTimeStore.setState({
      timeLeft: 1500,
      isRunning: false,
      mode: 'pomodoro',
      pomodorosCompleted: 0,
      history: {},
      sessionEndAt: null,
      sessionToken: 0,
      workerError: null,
      overflowStartedAt: null,
      flowStartedAt: null,
      countUpSeconds: 0,
      breakReturnsToFlow: false,
      flowBreakProposal: null,
    });
    useCommitmentStore.setState({ pending: null });
    settings();
    (useTaskStore.getState as ReturnType<typeof vi.fn>).mockReturnValue({
      activeTaskId: 'task-1',
      updateActPomo,
    });
    (getWorker as ReturnType<typeof vi.fn>).mockReturnValue(worker);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('overflow', () => {
    it('plays the alarm once at 00:00, then counts up and records the extra time', async () => {
      settings({ overflowEnabled: true });
      await useTimeStore.getState().startTimer();
      const endAt = useTimeStore.getState().sessionEndAt!;

      vi.setSystemTime(endAt);
      useTimeStore.getState().tick();

      let state = useTimeStore.getState();
      expect(state.isRunning).toBe(true);
      expect(state.mode).toBe('pomodoro');
      expect(state.sessionEndAt).toBeNull();
      expect(state.overflowStartedAt).toBe(endAt);
      expect(state.pomodorosCompleted).toBe(1);
      expect(state.history[today()].pomodoro).toBe(1);
      expect(updateActPomo).toHaveBeenCalledTimes(1);
      expect(emitted('timer:complete')).toEqual([['timer:complete', 'pomodoro']]);

      // 3 min 12 s later: still one alarm, display counts up.
      vi.setSystemTime(endAt + 192_000);
      useTimeStore.getState().tick();
      await useTimeStore.getState().syncWithWallClock();
      state = useTimeStore.getState();
      expect(state.countUpSeconds).toBe(192);
      expect(emitted('timer:complete')).toHaveLength(1);
      expect(formatOverflow(state.countUpSeconds)).toBe('+03:12');
      expect(describeOverflow(state.countUpSeconds)).toBe('3 minutes 12 seconds over');

      useTimeStore.getState().finishOverflow();
      state = useTimeStore.getState();
      expect(state.mode).toBe('short');
      expect(state.isRunning).toBe(false);
      expect(state.overflowStartedAt).toBeNull();
      expect(state.pomodorosCompleted).toBe(1);
      expect(state.history[today()].pomodoro).toBe(1);
      expect(emitted('timer:overflowFinished')).toEqual([
        ['timer:overflowFinished', { overflowSeconds: 192, focusedSeconds: 1500 + 192, endedAt: endAt + 192_000 }],
      ]);
      expect(emitted('timer:complete')).toHaveLength(1);
    });

    it('Space (pause) and reset finish an overflowing session instead of losing it', () => {
      settings({ overflowEnabled: true });
      useTimeStore.setState({ isRunning: true, sessionEndAt: T0 - 1000 });
      useTimeStore.getState().tick();
      expect(useTimeStore.getState().overflowStartedAt).not.toBeNull();

      useTimeStore.getState().pauseTimer();
      expect(useTimeStore.getState().mode).toBe('short');
      expect(emitted('timer:overflowFinished')).toHaveLength(1);
      expect(emitted('timer:abandoned')).toHaveLength(0);

      useTimeStore.setState({ mode: 'pomodoro', isRunning: true, sessionEndAt: Date.now() - 1000 });
      useTimeStore.getState().tick();
      useTimeStore.getState().resetTimer();
      expect(emitted('timer:overflowFinished')).toHaveLength(2);
      expect(useTimeStore.getState().pomodorosCompleted).toBe(2);
    });

    it('auto-starts the break after Finish when auto-start breaks is on', () => {
      settings({ overflowEnabled: true, autoStartBreaks: true });
      useTimeStore.setState({ isRunning: true, sessionEndAt: T0 - 1000 });
      useTimeStore.getState().tick();
      useTimeStore.getState().finishOverflow();
      const state = useTimeStore.getState();
      expect(state.mode).toBe('short');
      expect(state.isRunning).toBe(true);
      expect(state.sessionEndAt).toBe(T0 + 300_000);
    });

    it('does not overflow breaks', () => {
      settings({ overflowEnabled: true });
      useTimeStore.setState({ mode: 'short', timeLeft: 1, isRunning: true, sessionEndAt: T0 - 1 });
      useTimeStore.getState().tick();
      const state = useTimeStore.getState();
      expect(state.overflowStartedAt).toBeNull();
      expect(state.mode).toBe('pomodoro');
      expect(state.isRunning).toBe(false);
    });

    it('is off by default: a pomodoro moves on to its break at 00:00', () => {
      useTimeStore.setState({ isRunning: true, sessionEndAt: T0 - 1 });
      useTimeStore.getState().tick();
      expect(useTimeStore.getState().overflowStartedAt).toBeNull();
      expect(useTimeStore.getState().mode).toBe('short');
    });
  });

  describe('flow mode', () => {
    it('counts up and proposes a break of one fifth of the time worked', async () => {
      useTimeStore.getState().setMode('flow');
      expect(useTimeStore.getState().timeLeft).toBe(0);
      await useTimeStore.getState().startTimer();
      expect(useTimeStore.getState().flowStartedAt).toBe(T0);

      vi.setSystemTime(T0 + 30 * 60_000);
      useTimeStore.getState().tick();
      expect(useTimeStore.getState().countUpSeconds).toBe(1800);

      useTimeStore.getState().stopFlow();
      const state = useTimeStore.getState();
      expect(state.isRunning).toBe(false);
      expect(state.mode).toBe('flow');
      expect(state.flowBreakProposal).toBe(6);
      // >= one pomodoro duration: counts as one pomodoro everywhere.
      expect(state.pomodorosCompleted).toBe(1);
      expect(state.history[today()].pomodoro).toBe(1);
      expect(updateActPomo).toHaveBeenCalledTimes(1);
      expect(emitted('timer:flowComplete')).toEqual([
        ['timer:flowComplete', { focusedSeconds: 1800, breakMinutes: 6, countedAsPomodoro: true, endedAt: T0 + 1_800_000 }],
      ]);
      expect(emitted('timer:complete')).toHaveLength(0);
    });

    it('keeps elapsed time across pause/resume and does not count short sessions as a pomodoro', async () => {
      useTimeStore.getState().setMode('flow');
      await useTimeStore.getState().startTimer();
      vi.setSystemTime(T0 + 4 * 60_000);
      useTimeStore.getState().pauseTimer();
      expect(useTimeStore.getState().countUpSeconds).toBe(240);

      vi.setSystemTime(T0 + 60 * 60_000);
      await useTimeStore.getState().startTimer();
      vi.setSystemTime(T0 + 66 * 60_000);
      useTimeStore.getState().stopFlow();

      const state = useTimeStore.getState();
      expect(state.flowBreakProposal).toBe(2);
      expect(state.pomodorosCompleted).toBe(0);
      expect(state.history).toEqual({});
      expect(emitted('timer:flowComplete')[0][1]).toMatchObject({ focusedSeconds: 600, countedAsPomodoro: false });
    });

    it('starts the proposed break in one click and returns to Flow afterwards', async () => {
      useTimeStore.setState({ mode: 'flow', flowBreakProposal: 6 });
      await useTimeStore.getState().startProposedBreak();
      let state = useTimeStore.getState();
      expect(state.mode).toBe('short');
      expect(state.isRunning).toBe(true);
      expect(state.sessionEndAt).toBe(T0 + 360_000);
      expect(state.flowBreakProposal).toBeNull();

      vi.setSystemTime(T0 + 360_000);
      useTimeStore.getState().tick();
      state = useTimeStore.getState();
      expect(state.mode).toBe('flow');
      expect(state.breakReturnsToFlow).toBe(false);
      expect(state.isRunning).toBe(false);
    });

    it('break proposal and counting rules', () => {
      expect(getFlowBreakMinutes(0)).toBe(2);
      expect(getFlowBreakMinutes(25 * 60)).toBe(5);
      expect(getFlowBreakMinutes(52 * 60)).toBe(10);
      expect(getFlowBreakMinutes(4 * 3600)).toBe(30);
      expect(flowCountsAsPomodoro(1499, 1500)).toBe(false);
      expect(flowCountsAsPomodoro(1500, 1500)).toBe(true);
    });
  });

  describe('commitment mode', () => {
    it('asks before resetting a focus session and reports the abandoned time', async () => {
      settings({ commitmentMode: true });
      await useTimeStore.getState().startTimer();
      vi.setSystemTime(T0 + 10 * 60_000);

      requestReset();
      expect(useCommitmentStore.getState().pending).toEqual({ kind: 'reset' });
      expect(useTimeStore.getState().isRunning).toBe(true);
      expect(emitted('timer:abandoned')).toHaveLength(0);

      cancelGiveUp();
      expect(useCommitmentStore.getState().pending).toBeNull();
      expect(useTimeStore.getState().isRunning).toBe(true);

      requestSwitch('short');
      expect(useCommitmentStore.getState().pending).toEqual({ kind: 'switch', target: 'short' });
      confirmGiveUp();

      const state = useTimeStore.getState();
      expect(state.mode).toBe('short');
      expect(state.isRunning).toBe(false);
      expect(state.history).toEqual({});
      expect(emitted('timer:abandoned')).toEqual([
        ['timer:abandoned', { mode: 'pomodoro', focusedSeconds: 600, endedAt: T0 + 600_000, commitment: true }],
      ]);
    });

    it('does not ask when off, but still counts the abandoned session honestly', async () => {
      await useTimeStore.getState().startTimer();
      vi.setSystemTime(T0 + 90_000);
      requestReset();
      expect(useCommitmentStore.getState().pending).toBeNull();
      expect(useTimeStore.getState().isRunning).toBe(false);
      expect(emitted('timer:abandoned')[0][1]).toMatchObject({ focusedSeconds: 90, commitment: false });
    });

    it('does not ask or report anything for an untouched session or a break', () => {
      settings({ commitmentMode: true });
      requestReset();
      expect(useCommitmentStore.getState().pending).toBeNull();

      useTimeStore.setState({ mode: 'short', timeLeft: 100 });
      requestReset();
      expect(useCommitmentStore.getState().pending).toBeNull();
      expect(emitted('timer:abandoned')).toHaveLength(0);
    });

    it('treats an abandoned Flow session the same way', async () => {
      settings({ commitmentMode: true });
      useTimeStore.getState().setMode('flow');
      await useTimeStore.getState().startTimer();
      vi.setSystemTime(T0 + 5 * 60_000);
      requestReset();
      confirmGiveUp();
      expect(emitted('timer:abandoned')[0][1]).toMatchObject({ mode: 'flow', focusedSeconds: 300 });
      expect(useTimeStore.getState().countUpSeconds).toBe(0);
    });
  });
});
