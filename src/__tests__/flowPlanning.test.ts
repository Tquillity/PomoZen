import { beforeEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';

import { useIntentionSync } from '../hooks/useIntentionSync';
import { useIntentionStore } from '../store/useIntentionStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTaskStore } from '../store/useTaskStore';
import { useTimeStore } from '../store/useTimeStore';
import { getIntentionAction } from '../utils/intention';
import { estimateFinishTime, getTaskRemainingPomodoros } from '../utils/taskPlanner';

describe('intention in Flow mode', () => {
  const idle = { mode: 'flow' as const, isRunning: false, timeLeft: 0, countUpSeconds: 0, flowBreakProposal: null };

  it('commits when Flow starts and keeps it across a pause', () => {
    expect(getIntentionAction(idle, { ...idle, isRunning: true }, false, 0)).toBe('commit');
    const running = { ...idle, isRunning: true };
    expect(getIntentionAction(running, { ...idle, countUpSeconds: 600 }, true, 0)).toBeNull();
    expect(getIntentionAction({ ...idle, countUpSeconds: 600 }, running, true, 0)).toBeNull();
  });

  it('clears when Flow is stopped and recorded, offers it again when nothing was recorded', () => {
    const running = { ...idle, isRunning: true };
    expect(getIntentionAction(running, { ...idle, flowBreakProposal: 5 }, true, 0)).toBe('clear');
    expect(getIntentionAction(running, idle, true, 0)).toBe('reset');
    expect(getIntentionAction({ ...idle, countUpSeconds: 90 }, idle, true, 0)).toBe('reset');
  });

  it('commits for an auto-started Flow session after a break', () => {
    expect(
      getIntentionAction({ mode: 'short', isRunning: true, timeLeft: 1 }, { ...idle, isRunning: true }, false, 300)
    ).toBe('commit');
  });

  describe('with the stores', () => {
    beforeEach(() => {
      useIntentionStore.setState({ draft: '', currentIntention: null });
      useSettingsStore.setState({ intentionPromptEnabled: true });
      useTaskStore.setState({ tasks: [], activeTaskId: null });
      useTimeStore.setState({ mode: 'flow', isRunning: false, timeLeft: 0, countUpSeconds: 0, flowBreakProposal: null });
    });

    it('locks in the typed intention for Flow and clears it after the session', () => {
      renderHook(() => useIntentionSync());
      useIntentionStore.getState().setDraft('Deep work on the parser');
      useTimeStore.setState({ isRunning: true });
      expect(useIntentionStore.getState().currentIntention).toBe('Deep work on the parser');

      useTimeStore.setState({ isRunning: false, countUpSeconds: 0, flowBreakProposal: 10 });
      expect(useIntentionStore.getState().currentIntention).toBeNull();
    });
  });
});

describe('finish estimate in Flow', () => {
  const now = new Date(2026, 10, 30, 9, 0, 0).getTime();
  const durations = { pomodoro: 25, short: 5, long: 15 };
  const base = {
    durations,
    longBreakInterval: 4,
    pomodorosCompleted: 0,
    mode: 'flow' as const,
    timeLeft: 0,
    now,
  };
  const minutes = (finish: number | null) => (finish === null ? null : (finish - now) / 60_000);

  it('counts elapsed Flow time as work, with no break before the remaining work', () => {
    // 3 pomodoros left, 10 min into Flow: 15 + 5 + 25 + 5 + 25.
    expect(minutes(estimateFinishTime({ ...base, remainingPomodoros: 3, flowElapsedSeconds: 600 }))).toBe(75);
    // Just started Flow: same as starting a pomodoro now.
    expect(minutes(estimateFinishTime({ ...base, remainingPomodoros: 1, flowElapsedSeconds: 0 }))).toBe(25);
  });

  it('caps the elapsed time at the active task estimate', () => {
    // Active task has 1 pomodoro left, other tasks 2; 40 min into Flow only
    // consumes the active task's 25 min.
    const finish = estimateFinishTime({
      ...base,
      remainingPomodoros: 3,
      flowElapsedSeconds: 40 * 60,
      activeTaskRemainingPomodoros: 1,
    });
    expect(minutes(finish)).toBe(25 + 5 + 25);
  });

  it('returns now when Flow already covers the plan', () => {
    expect(estimateFinishTime({ ...base, remainingPomodoros: 1, flowElapsedSeconds: 30 * 60 })).toBe(now);
  });

  it('computes a task remaining estimate', () => {
    expect(getTaskRemainingPomodoros(undefined)).toBe(0);
    expect(getTaskRemainingPomodoros({ id: 'a', title: 'a', completed: false, estPomodoros: 3, actPomodoros: 1 })).toBe(2);
    expect(getTaskRemainingPomodoros({ id: 'a', title: 'a', completed: true, estPomodoros: 3, actPomodoros: 1 })).toBe(0);
  });
});
