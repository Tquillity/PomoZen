import type { TimerMode } from '../types';
import { useSettingsStore } from '../store/useSettingsStore';
import { getDuration } from './timerDefaults';

/** Default number of pomodoros before a long break. */
export const POMODOROS_PER_CYCLE = 4;
export const MIN_LONG_BREAK_INTERVAL = 2;
export const MAX_LONG_BREAK_INTERVAL = 8;

export const clampLongBreakInterval = (value: number): number => {
  if (!Number.isFinite(value)) return POMODOROS_PER_CYCLE;
  return Math.min(MAX_LONG_BREAK_INTERVAL, Math.max(MIN_LONG_BREAK_INTERVAL, Math.round(value)));
};

/**
 * The user's long-break interval (pomodoros per cycle), read at call time so
 * every caller (auto-advance, skip, tray, meter) follows the current setting.
 */
export const getPomodorosPerCycle = (): number =>
  clampLongBreakInterval(
    useSettingsStore.getState?.()?.longBreakInterval ?? POMODOROS_PER_CYCLE
  );

export interface ScheduleSegment {
  key: string;
  shortLabel: string;
  label: string;
  kind: 'focus' | 'break';
}

export const getScheduleSegments = (
  perCycle: number = getPomodorosPerCycle()
): readonly ScheduleSegment[] => {
  const segments: ScheduleSegment[] = [];
  for (let i = 1; i <= perCycle; i += 1) {
    segments.push({ key: `pomodoro-${i}`, shortLabel: `P${i}`, label: `Pomodoro ${i}`, kind: 'focus' });
    if (i < perCycle) {
      segments.push({ key: `break-${i}`, shortLabel: `B${i}`, label: `Break ${i}`, kind: 'break' });
    }
  }
  segments.push({ key: 'long-break', shortLabel: 'L', label: 'Long Break', kind: 'break' });
  return segments;
};

export const getCyclePomodorosCompleted = (
  pomodorosCompleted: number,
  perCycle: number = getPomodorosPerCycle()
) => pomodorosCompleted % perCycle;

export const isLongBreakSlot = (
  pomodorosCompleted: number,
  perCycle: number = getPomodorosPerCycle()
) =>
  pomodorosCompleted > 0 &&
  getCyclePomodorosCompleted(pomodorosCompleted, perCycle) === 0;

export const getScheduledBreakMode = (
  pomodorosCompleted: number,
  perCycle: number = getPomodorosPerCycle()
): Extract<TimerMode, 'short' | 'long'> =>
  (pomodorosCompleted + 1) % perCycle === 0 ? 'long' : 'short';

export const getNextScheduledMode = (
  mode: TimerMode,
  pomodorosCompleted: number,
  perCycle: number = getPomodorosPerCycle()
): TimerMode =>
  mode === 'pomodoro' ? getScheduledBreakMode(pomodorosCompleted, perCycle) : 'pomodoro';

export const getCurrentScheduleStep = (
  mode: TimerMode,
  pomodorosCompleted: number,
  perCycle: number = getPomodorosPerCycle()
) => {
  const cyclePomodorosCompleted = getCyclePomodorosCompleted(pomodorosCompleted, perCycle);

  if (mode === 'pomodoro') {
    return cyclePomodorosCompleted * 2;
  }

  if (isLongBreakSlot(pomodorosCompleted, perCycle)) {
    return perCycle * 2 - 1;
  }

  return Math.max(0, cyclePomodorosCompleted * 2 - 1);
};

export const getCurrentCycleLabel = (
  mode: TimerMode,
  pomodorosCompleted: number,
  perCycle: number = getPomodorosPerCycle()
) => {
  const cyclePomodorosCompleted = getCyclePomodorosCompleted(pomodorosCompleted, perCycle);

  if (mode === 'pomodoro') {
    return `Pomodoro ${cyclePomodorosCompleted + 1} of ${perCycle}`;
  }

  if (isLongBreakSlot(pomodorosCompleted, perCycle)) {
    return 'Long break';
  }

  return `Break ${cyclePomodorosCompleted} of ${perCycle - 1}`;
};

export const getNextCycleLabel = (
  mode: TimerMode,
  pomodorosCompleted: number,
  perCycle: number = getPomodorosPerCycle()
) => {
  if (mode === 'pomodoro') {
    return getScheduledBreakMode(pomodorosCompleted, perCycle) === 'long'
      ? 'Long break'
      : 'Short break';
  }

  const cyclePomodorosCompleted = getCyclePomodorosCompleted(pomodorosCompleted, perCycle);
  const nextPomodoroNumber =
    cyclePomodorosCompleted === 0 ? 1 : cyclePomodorosCompleted + 1;

  return `Pomodoro ${nextPomodoroNumber} of ${perCycle}`;
};

export const getCurrentSessionProgress = (
  mode: TimerMode,
  timeLeft: number
) => {
  const duration = getDuration(mode);

  if (duration <= 0) {
    return 0;
  }

  return Math.min(1, Math.max(0, (duration - timeLeft) / duration));
};
