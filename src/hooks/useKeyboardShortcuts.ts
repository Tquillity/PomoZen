import { useEffect } from 'react';
import { useTimeStore } from '../store/useTimeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { requestReset } from '../services/focusActions';

const TEXT_ENTRY_TAGS = new Set(['input', 'textarea', 'select']);
/** Elements whose native activation key is Space/Enter. */
const ACTIVATABLE_TAGS = new Set(['button', 'a', 'summary']);

const isDialogOpen = () =>
  document.querySelector('[role="dialog"], [role="alertdialog"], [aria-modal="true"]') !== null;

/**
 * Global keyboard shortcuts:
 *  Space  start / pause
 *  R      reset
 *  M      toggle sound
 *  F      toggle focus mode
 *
 * State and actions are read from the stores at key-press time, so the hook
 * does not subscribe its host component to the per-second timer updates.
 */
export const useKeyboardShortcuts = () => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isDialogOpen()) return;

      const active = document.activeElement as HTMLElement | null;
      const tag = active?.tagName?.toLowerCase() ?? '';

      if (TEXT_ENTRY_TAGS.has(tag) || active?.isContentEditable) return;

      const key = e.key.toLowerCase();
      const isActivationKey = key === ' ' || key === 'enter';

      // Let focused buttons/links handle Space/Enter natively, but keep the
      // letter shortcuts working after e.g. clicking Start.
      if (
        isActivationKey &&
        (ACTIVATABLE_TAGS.has(tag) || active?.getAttribute('role') === 'button')
      ) {
        return;
      }

      switch (key) {
        case ' ': {
          e.preventDefault();
          const { isRunning, startTimer, pauseTimer } = useTimeStore.getState();
          if (isRunning) pauseTimer();
          else startTimer();
          break;
        }
        case 'r':
          // Asks first in commitment mode during focus.
          requestReset();
          break;
        case 'm':
          useSettingsStore.getState().toggleSound();
          break;
        case 'f':
          useSettingsStore.getState().toggleFocusMode();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
};
