/**
 * @fileoverview Session actions that respect commitment mode.
 *
 * Reset, skip and mode switches go through here from every entry point
 * (buttons, keyboard, tray). With commitment mode on and a focus session in
 * progress they ask "Give up this session?" first; abandoned sessions are
 * reported by the time store as `timer:abandoned`.
 *
 * @module focusActions
 */

import { useCommitmentStore } from '../store/useCommitmentStore';
import type { GiveUpAction } from '../store/useCommitmentStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTimeStore } from '../store/useTimeStore';
import type { TimerMode } from '../types';
import { getDuration } from '../utils/timerDefaults';
import { getNextScheduledMode } from '../utils/timerSchedule';

/** A focus session has started and is not finished (overflow counts as finished). */
export const isFocusSessionInProgress = (): boolean => {
  const { mode, isRunning, timeLeft, countUpSeconds, overflowStartedAt } = useTimeStore.getState();
  if (overflowStartedAt !== null) return false;
  if (mode === 'flow') return isRunning || countUpSeconds > 0;
  if (mode === 'pomodoro') return isRunning || timeLeft < getDuration('pomodoro');
  return false;
};

export const needsGiveUpConfirmation = (): boolean =>
  useSettingsStore.getState().commitmentMode && isFocusSessionInProgress();

const perform = (action: GiveUpAction) => {
  const time = useTimeStore.getState();
  if (action.kind === 'reset') {
    time.resetTimer();
  } else if (action.kind === 'skip') {
    if (time.overflowStartedAt !== null) time.finishOverflow();
    else if (time.mode === 'flow') time.stopFlow();
    else time.switchModeWithSkip(getNextScheduledMode(time.mode, time.pomodorosCompleted));
  } else if (action.target !== time.mode) {
    time.switchModeWithSkip(action.target);
  }
};

const run = (action: GiveUpAction) => {
  if (needsGiveUpConfirmation()) {
    useCommitmentStore.getState().request(action);
  } else {
    perform(action);
  }
};

export const requestReset = () => run({ kind: 'reset' });
export const requestSkip = () => run({ kind: 'skip' });
export const requestSwitch = (target: TimerMode) => run({ kind: 'switch', target });

/** The user confirmed giving up: run the pending action. */
export const confirmGiveUp = () => {
  const { pending, clear } = useCommitmentStore.getState();
  clear();
  if (pending) perform(pending);
};

export const cancelGiveUp = () => useCommitmentStore.getState().clear();
