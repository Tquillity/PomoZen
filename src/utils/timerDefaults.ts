import type { TimedMode, TimerMode } from '../types';
import { useSettingsStore } from '../store/useSettingsStore';

export const DEFAULT_DURATIONS: Record<TimedMode, number> = {
  pomodoro: 25,
  short: 5,
  long: 15,
};

/**
 * Countdown length of a mode in seconds. Flow counts up and has no fixed
 * length, so it returns 0.
 */
export const getDuration = (mode: TimerMode): number => {
  if (mode === 'flow') return 0;
  const durations =
    useSettingsStore.getState?.()?.durations ?? DEFAULT_DURATIONS;
  return durations[mode] * 60;
};
