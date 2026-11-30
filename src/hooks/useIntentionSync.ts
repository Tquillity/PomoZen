import { useEffect } from 'react';
import { useTimeStore } from '../store/useTimeStore';
import { useTaskStore } from '../store/useTaskStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useIntentionStore } from '../store/useIntentionStore';
import { getDuration } from '../utils/timerDefaults';
import { getIntentionAction } from '../utils/intention';

/**
 * Locks in the "What will you do?" intention whenever a focus session starts
 * (from any path: button, Space, palette, tray, auto-start) and clears it when
 * the session ends. Reads the timer through a subscription so it never
 * re-renders on ticks.
 */
export const useIntentionSync = () => {
  useEffect(() => {
    return useTimeStore.subscribe((state, prev) => {
      const intention = useIntentionStore.getState();
      const action = getIntentionAction(
        prev,
        state,
        intention.currentIntention !== null,
        getDuration(state.mode)
      );
      if (action === null) return;

      if (action === 'commit') {
        if (!useSettingsStore.getState().intentionPromptEnabled) {
          intention.clearIntention();
          return;
        }
        const { tasks, activeTaskId } = useTaskStore.getState();
        const activeTitle = tasks.find((t) => t.id === activeTaskId)?.title ?? '';
        intention.commitIntention(activeTitle);
      } else if (action === 'clear') {
        intention.clearIntention();
      } else {
        intention.clearIntention(true);
      }
    });
  }, []);
};
