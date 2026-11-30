import { beforeEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { getIntentionAction } from '../utils/intention';
import { useIntentionStore } from '../store/useIntentionStore';
import { useIntentionSync } from '../hooks/useIntentionSync';
import { useTimeStore } from '../store/useTimeStore';
import { useTaskStore } from '../store/useTaskStore';
import { useSettingsStore } from '../store/useSettingsStore';

const FULL = 1500;

describe('getIntentionAction', () => {
  const idle = { mode: 'pomodoro' as const, isRunning: false, timeLeft: FULL };

  it('commits when a fresh focus session starts', () => {
    expect(getIntentionAction(idle, { ...idle, isRunning: true }, false, FULL)).toBe('commit');
    expect(getIntentionAction(idle, { ...idle, isRunning: true }, true, FULL)).toBeNull();
  });

  it('clears on mode change and commits for an auto-started focus session', () => {
    expect(getIntentionAction({ ...idle, isRunning: true }, { mode: 'short', isRunning: false, timeLeft: 300 }, true, FULL)).toBe('clear');
    expect(getIntentionAction({ mode: 'short', isRunning: true, timeLeft: 1 }, { ...idle, isRunning: true }, false, FULL)).toBe('commit');
  });

  it('resets when the focus session is reset to full length', () => {
    expect(getIntentionAction({ ...idle, timeLeft: 900 }, idle, true, FULL)).toBe('reset');
  });
});

describe('intention store + sync', () => {
  beforeEach(() => {
    useIntentionStore.setState({ draft: '', currentIntention: null });
    useSettingsStore.setState({ intentionPromptEnabled: true, durations: { pomodoro: 25, short: 5, long: 15 } });
    useTaskStore.setState({
      tasks: [{ id: 't', title: 'Write report', completed: false, estPomodoros: 1, actPomodoros: 0 }],
      activeTaskId: 't',
    });
    useTimeStore.setState({ mode: 'pomodoro', isRunning: false, timeLeft: FULL });
  });

  it('uses the typed intention, or the active task title by default', () => {
    renderHook(() => useIntentionSync());
    useIntentionStore.getState().setDraft('  Outline section 2 ');
    useTimeStore.setState({ isRunning: true });
    expect(useIntentionStore.getState().currentIntention).toBe('Outline section 2');

    useTimeStore.setState({ mode: 'short', isRunning: false, timeLeft: 300 });
    expect(useIntentionStore.getState().currentIntention).toBeNull();

    useTimeStore.setState({ mode: 'pomodoro', isRunning: false, timeLeft: FULL });
    useTimeStore.setState({ isRunning: true });
    expect(useIntentionStore.getState().currentIntention).toBe('Write report');
  });

  it('keeps the intention across pause and offers it again after a reset', () => {
    renderHook(() => useIntentionSync());
    useIntentionStore.getState().setDraft('Fix bug');
    useTimeStore.setState({ isRunning: true });
    useTimeStore.setState({ isRunning: false, timeLeft: 900 });
    expect(useIntentionStore.getState().currentIntention).toBe('Fix bug');

    useTimeStore.setState({ timeLeft: FULL });
    expect(useIntentionStore.getState()).toMatchObject({ currentIntention: null, draft: 'Fix bug' });
  });

  it('does nothing when the prompt is disabled', () => {
    useSettingsStore.setState({ intentionPromptEnabled: false });
    renderHook(() => useIntentionSync());
    useTimeStore.setState({ isRunning: true });
    expect(useIntentionStore.getState().currentIntention).toBeNull();
  });
});
