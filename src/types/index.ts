/**
 * Every timer mode. `flow` is an open-ended, count-up focus session; the
 * other modes count down from a configured duration.
 */
export type TimerMode = 'pomodoro' | 'short' | 'long' | 'flow';

/** Modes with a configurable countdown duration (see `durations`). */
export type TimedMode = Exclude<TimerMode, 'flow'>;

/** Focus modes (as opposed to breaks). */
export type FocusMode = Extract<TimerMode, 'pomodoro' | 'flow'>;

export const TIMED_MODES: readonly TimedMode[] = ['pomodoro', 'short', 'long'];
export const TIMER_MODES: readonly TimerMode[] = ['pomodoro', 'short', 'long', 'flow'];

export const isTimedMode = (mode: TimerMode): mode is TimedMode => mode !== 'flow';
export const isFocusMode = (mode: TimerMode): mode is FocusMode =>
  mode === 'pomodoro' || mode === 'flow';

/**
 * Completed sessions per day. Flow sessions are recorded as `pomodoro` when
 * they last at least one pomodoro duration (see utils/focusModes.ts).
 */
export interface DailyStats {
  pomodoro: number;
  short: number;
  long: number;
}

export type HistoryByDate = Record<string, DailyStats>;

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  estPomodoros: number;
  actPomodoros: number; // Actual pomodoros spent
}
