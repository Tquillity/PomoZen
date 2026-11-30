import { useEffect } from 'react';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTimeStore } from '../store/useTimeStore';
import { playTick } from '../services/sound.service';
import { isFocusMode } from '../types';

/**
 * Optional soft tick once per second during focus. Driven by the store's
 * per-second updates (which come from the worker), never by its own timer.
 * Subscribes outside React so the host component does not re-render.
 */
export const useFocusTicking = () => {
  useEffect(() =>
    useTimeStore.subscribe((state, previous) => {
      if (!state.isRunning || !isFocusMode(state.mode)) return;
      if (state.timeLeft === previous.timeLeft && state.countUpSeconds === previous.countUpSeconds) return;
      // No tick in overflow: the session is already over.
      if (state.overflowStartedAt !== null) return;
      const { tickingEnabled, isAudioUnlocked } = useSettingsStore.getState();
      if (tickingEnabled && isAudioUnlocked) playTick();
    }), []);
};
