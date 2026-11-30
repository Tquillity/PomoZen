import { useEffect } from 'react';
import { useSettingsStore } from '../store/useSettingsStore';
import { playAlarm, sendNotification } from '../services/sound.service';
import { events } from '../services/event.service';
import { useTimeStore } from '../store/useTimeStore';
import { getScheduledBreakMode } from '../utils/timerSchedule';
import { isTauriRuntime } from '../utils/platform';

export const useTimerEffects = () => {
  useEffect(() => {
    const unsubscribe = events.on('timer:complete', (completedMode) => {
      const { soundEnabled, notificationsEnabled } = useSettingsStore.getState();

      if (soundEnabled) {
        playAlarm();
      }

      // Desktop: Rust shows the native notification at the deadline.
      if (notificationsEnabled && !isTauriRuntime()) {
        if (typeof useTimeStore.getState().overflowStartedAt === 'number') {
          // Overflow: the pomodoro is done but keeps counting until Finish.
          sendNotification("Time's up!", 'Keep going if you are in the zone, then press Finish for your break.');
        } else if (completedMode === 'pomodoro') {
          // The store emits after moving to the next session, so the current
          // mode is the upcoming break when one follows.
          const { mode, pomodorosCompleted } = useTimeStore.getState();
          const nextBreakMode =
            mode === 'pomodoro' ? getScheduledBreakMode(pomodorosCompleted) : mode;

          sendNotification(
            'Break Time!',
            `Great job! Take a ${nextBreakMode === 'long' ? 'long' : 'short'} break.`
          );
        } else {
          sendNotification('Back to Work!', "Break is over. Let's focus.");
        }
      }

    });

    return unsubscribe;
  }, []);
};
