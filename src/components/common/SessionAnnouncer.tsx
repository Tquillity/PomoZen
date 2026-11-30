import { useEffect, useState } from 'react';
import { events } from '../../services/event.service';
import { useTimeStore } from '../../store/useTimeStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { getNextScheduledMode } from '../../utils/timerSchedule';
import { getCompletionMessage } from '../../utils/sessionAnnouncement';

const VISIBLE_MS = 4000;

/**
 * Announces session completion to assistive technology through a polite live
 * region, and shows the same message briefly on screen so the flash from
 * VisualBell (skipped under prefers-reduced-motion) is never the only cue.
 */
export const SessionAnnouncer = () => {
  const [message, setMessage] = useState('');
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    let timeoutId: number | null = null;

    const unsubscribe = events.on('timer:complete', (completedMode) => {
      // The event fires before the store advances to the next session, so
      // derive the next mode from the pre-completion cycle position.
      const { pomodorosCompleted, overflowStartedAt } = useTimeStore.getState();
      const { autoStartBreaks, autoStartPomodoros } = useSettingsStore.getState();
      const nextMode = getNextScheduledMode(completedMode, pomodorosCompleted);
      const autoStarts = nextMode === 'pomodoro' ? autoStartPomodoros : autoStartBreaks;

      setMessage(
        typeof overflowStartedAt === 'number'
          ? "Time's up. The timer keeps counting; press Finish when you are ready for a break."
          : getCompletionMessage(completedMode, nextMode, autoStarts)
      );
      setIsVisible(true);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => setIsVisible(false), VISIBLE_MS);
    });

    return () => {
      unsubscribe();
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, []);

  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {message}
      </div>
      {isVisible && (
        <div
          aria-hidden="true"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-full bg-(--toast-bg) px-4 py-2 text-sm font-medium text-white shadow-xl pointer-events-none"
        >
          {message}
        </div>
      )}
    </>
  );
};
