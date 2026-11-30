/**
 * @fileoverview Buttons on the native "session complete" notification and
 * what they do (desktop only). Rust shows the notification at the deadline
 * and sends the pressed button's id back as `notify://action`.
 *
 * - `start`: start the next session (offered when it does not auto-start).
 * - `extend`: "+5 min" — go back to focus for five more minutes. The
 *   extension continues the session that just ended, so when it completes it
 *   is not counted as a second pomodoro.
 * - `skip`: skip the break that follows.
 * - `finish`: finish an overflowing pomodoro and move on to its break.
 *
 * @module notificationActions
 */

import { format } from 'date-fns';

import { events } from './event.service';
import { requestSkip } from './focusActions';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTaskStore } from '../store/useTaskStore';
import { useTimeStore } from '../store/useTimeStore';
import type { TimerMode } from '../types';
import { getDuration } from '../utils/timerDefaults';
import { getScheduledBreakMode } from '../utils/timerSchedule';

export interface NotificationAction {
  id: 'start' | 'extend' | 'skip' | 'finish';
  label: string;
}

export const EXTEND_MINUTES = 5;

const isBreak = (mode: TimerMode) => mode === 'short' || mode === 'long';

/**
 * Buttons for the notification shown when the current session ends. Built
 * from the running session (before it ends), so they match what happens next.
 */
export const buildSessionEndActions = (): NotificationAction[] => {
  const { mode, overflowStartedAt, pomodorosCompleted, breakReturnsToFlow } = useTimeStore.getState();
  const { autoStartBreaks, autoStartPomodoros, overflowEnabled } = useSettingsStore.getState();

  if (mode === 'pomodoro') {
    if (overflowStartedAt !== null || overflowEnabled) {
      return [{ id: 'finish', label: 'Start break' }];
    }
    const nextBreak = getScheduledBreakMode(pomodorosCompleted);
    return [
      ...(autoStartBreaks
        ? []
        : [{ id: 'start', label: nextBreak === 'long' ? 'Start long break' : 'Start break' } as const]),
      { id: 'extend', label: `+${EXTEND_MINUTES} min` },
      { id: 'skip', label: 'Skip break' },
    ];
  }
  if (isBreak(mode) && !autoStartPomodoros) {
    return [{ id: 'start', label: breakReturnsToFlow ? 'Start Flow' : 'Start focus' }];
  }
  return [];
};

// --- "+5 min" extension ---

let endExtension: (() => void) | null = null;

/**
 * The extension finished: the original pomodoro was already counted, so take
 * back the second count (stats, cycle position, task) and restore the break
 * that was scheduled after the original session.
 */
const undoSecondCount = (endedAt: number, breakMode: TimerMode) => {
  const time = useTimeStore.getState();
  const dayKey = format(new Date(endedAt), 'yyyy-MM-dd');
  const day = time.history[dayKey];
  useTimeStore.setState({
    pomodorosCompleted: Math.max(0, time.pomodorosCompleted - 1),
    ...(day && day.pomodoro > 0
      ? { history: { ...time.history, [dayKey]: { ...day, pomodoro: day.pomodoro - 1 } } }
      : {}),
  });

  const { activeTaskId, tasks } = useTaskStore.getState();
  if (activeTaskId && Array.isArray(tasks)) {
    useTaskStore.setState({
      tasks: tasks.map((task) =>
        task.id === activeTaskId ? { ...task, actPomodoros: Math.max(0, task.actPomodoros - 1) } : task
      ),
    });
  }

  // Let the time store finish its own update first.
  setTimeout(() => {
    const now = useTimeStore.getState();
    if (now.mode === breakMode || !isBreak(now.mode)) return;
    const wasRunning = now.isRunning;
    now.switchModeWithSkip(breakMode);
    useTimeStore.setState({ timeLeft: getDuration(breakMode) });
    if (wasRunning) void useTimeStore.getState().startTimer();
  }, 0);
};

/**
 * Go back to focus for `minutes` more after a pomodoro has ended. Only
 * possible during (or right before) the break that followed it.
 */
export const extendFinishedFocus = (minutes = EXTEND_MINUTES): boolean => {
  const time = useTimeStore.getState();
  if (!isBreak(time.mode) || time.pomodorosCompleted < 1 || time.overflowStartedAt !== null) return false;
  const breakMode = time.mode;

  endExtension?.();
  time.setMode('pomodoro');
  useTimeStore.setState({ timeLeft: minutes * 60 });

  const offCompleted = events.on('session:completed', (session) => {
    if (session.mode !== 'pomodoro') return;
    endExtension?.();
    undoSecondCount(session.endedAt, breakMode);
  });
  const offStopped = events.on('session:stopped', (session) => {
    if (session.mode === 'pomodoro') endExtension?.();
  });
  endExtension = () => {
    offCompleted();
    offStopped();
    endExtension = null;
  };

  void useTimeStore.getState().startTimer();
  return true;
};

/** A notification button was pressed. */
export const handleNotificationAction = (id: string) => {
  const time = useTimeStore.getState();
  switch (id) {
    case 'start':
      if (!time.isRunning) void time.startTimer();
      break;
    case 'finish':
      if (time.overflowStartedAt !== null) time.finishOverflow();
      break;
    case 'extend':
      extendFinishedFocus();
      break;
    case 'skip':
      if (isBreak(time.mode)) requestSkip();
      break;
    default:
      break;
  }
};
