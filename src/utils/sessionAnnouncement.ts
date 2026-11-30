import type { TimerMode } from '../types';

const COMPLETED_LABELS: Record<TimerMode, string> = {
  pomodoro: 'Pomodoro complete.',
  short: 'Short break complete.',
  long: 'Long break complete.',
  flow: 'Flow session complete.',
};

const NEXT_LABELS: Record<TimerMode, string> = {
  pomodoro: 'Focus session',
  short: 'Short break',
  long: 'Long break',
  flow: 'Flow session',
};

export const getCompletionMessage = (
  completedMode: TimerMode,
  nextMode: TimerMode,
  autoStarts: boolean
): string =>
  `${COMPLETED_LABELS[completedMode]} ${NEXT_LABELS[nextMode]} ${autoStarts ? 'started' : 'is up next'}.`;
