import { useEffect } from 'react';
import { useTimeStore } from '../store/useTimeStore';
import { formatTime } from '../utils/timeUtils';
import { IS_DESKTOP } from '../utils/platform';
import type { TimerMode } from '../types';

const MODE_LABELS: Record<TimerMode, string> = {
  pomodoro: 'Focus',
  short: 'Short Break',
  long: 'Long Break',
  flow: 'Flow',
};

const WEB_IDLE_TITLE = 'Free Pomodoro Timer Online for Focus and Study | PomoZen';
const DESKTOP_IDLE_TITLE = 'PomoZen';

export const getDocumentTitle = (
  timeLeft: number,
  isRunning: boolean,
  mode: TimerMode,
  isDesktop: boolean = IS_DESKTOP
): string => {
  if (!isRunning) return isDesktop ? DESKTOP_IDLE_TITLE : WEB_IDLE_TITLE;

  const timeString = formatTime(timeLeft);
  return isDesktop
    ? `${timeString} · ${MODE_LABELS[mode]}`
    : `${timeString} | Focusing with PomoZen`;
};

/**
 * Keeps document.title in sync with the timer.
 *
 * Subscribes to the store outside React's render cycle so the component that
 * calls this hook (App) does not re-render on every tick.
 */
export const useDocumentTitle = () => {
  useEffect(() => {
    const apply = () => {
      const { timeLeft, isRunning, mode } = useTimeStore.getState();
      const next = getDocumentTitle(timeLeft, isRunning, mode);
      if (document.title !== next) document.title = next;
    };

    apply();
    return useTimeStore.subscribe(apply);
  }, []);
};
