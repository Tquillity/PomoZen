import { useEffect } from 'react';
import { useTaskStore } from '../store/useTaskStore';

/** Milliseconds until just after the next local midnight. */
export const msUntilNextDay = (now: Date = new Date()): number => {
  const next = new Date(now);
  next.setHours(24, 0, 1, 0);
  return Math.max(1000, next.getTime() - now.getTime());
};

/**
 * Keeps the Today planner on the current day: carries unfinished tasks over
 * and archives completed ones when the date changes (at midnight, or when the
 * app comes back after sleep / a long time in the background).
 */
export const useDayRollover = () => {
  useEffect(() => {
    let timeoutId: number | null = null;

    const rollover = () => useTaskStore.getState().rolloverToDay();

    const schedule = () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => {
        rollover();
        schedule();
      }, msUntilNextDay());
    };

    const handleWake = () => {
      if (document.visibilityState === 'hidden') return;
      rollover();
      schedule();
    };

    rollover();
    schedule();
    window.addEventListener('focus', handleWake);
    document.addEventListener('visibilitychange', handleWake);

    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      window.removeEventListener('focus', handleWake);
      document.removeEventListener('visibilitychange', handleWake);
    };
  }, []);
};
