import { useEffect, useRef } from 'react';
import { useTimeStore } from '../store/useTimeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useUIStore } from '../store/useUIStore';
import { requestReset } from '../services/focusActions';
import {
  focusNewTaskInput,
  requestModeSwitch,
  skipToNext,
  type DirtySwitchHandler,
} from '../services/command.service';
import type { TimerMode } from '../types';

const TEXT_ENTRY_TAGS = new Set(['input', 'textarea', 'select']);
/** Elements whose native activation key is Space/Enter. */
const ACTIVATABLE_TAGS = new Set(['button', 'a', 'summary']);

const MODE_KEYS: Record<string, TimerMode> = { '1': 'pomodoro', '2': 'short', '3': 'long', '4': 'flow' };

const isDialogOpen = () =>
  document.querySelector('[role="dialog"], [role="alertdialog"], [aria-modal="true"]') !== null;

export interface KeyboardShortcutOptions {
  /** Confirmation flow for switching mode mid-session (1/2/3). */
  onDirtySwitch?: DirtySwitchHandler;
}

/**
 * Global keyboard shortcuts:
 *  Ctrl/Cmd+K  command palette (works from anywhere, also in text fields)
 *  Space  start / pause
 *  R      reset (asks first in commitment mode during focus)
 *  S      skip to the next session (Flow: stop; overflow: finish)
 *  1/2/3/4  switch mode: focus, short, long, Flow (asks to confirm mid-session)
 *  N      focus the add-task input
 *  M      toggle sound
 *  F      toggle focus mode
 *  ?      keyboard shortcut cheat sheet
 *
 * State and actions are read from the stores at key-press time, so the hook
 * does not subscribe its host component to the per-second timer updates.
 */
export const useKeyboardShortcuts = (options: KeyboardShortcutOptions = {}) => {
  const onDirtySwitchRef = useRef<DirtySwitchHandler | undefined>(options.onDirtySwitch);

  useEffect(() => {
    onDirtySwitchRef.current = options.onDirtySwitch;
  }, [options.onDirtySwitch]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;

      const key = e.key.toLowerCase();

      // Ctrl/Cmd+K is the one modifier combo we handle, and it is allowed
      // while typing. It toggles the palette but never opens over another dialog.
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === 'k') {
        const ui = useUIStore.getState();
        if (ui.isCommandPaletteOpen) {
          e.preventDefault();
          ui.closeCommandPalette();
          return;
        }
        if (isDialogOpen()) return;
        e.preventDefault();
        ui.openCommandPalette();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isDialogOpen()) return;

      const active = document.activeElement as HTMLElement | null;
      const tag = active?.tagName?.toLowerCase() ?? '';

      if (TEXT_ENTRY_TAGS.has(tag) || active?.isContentEditable) return;

      const isActivationKey = key === ' ' || key === 'enter';

      // Let focused buttons/links handle Space/Enter natively, but keep the
      // letter shortcuts working after e.g. clicking Start.
      if (
        isActivationKey &&
        (ACTIVATABLE_TAGS.has(tag) || active?.getAttribute('role') === 'button')
      ) {
        return;
      }

      if (key in MODE_KEYS) {
        requestModeSwitch(MODE_KEYS[key], onDirtySwitchRef.current);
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
        case 's':
          skipToNext();
          break;
        case 'n':
          if (focusNewTaskInput()) e.preventDefault();
          break;
        case 'm':
          useSettingsStore.getState().toggleSound();
          break;
        case 'f':
          useSettingsStore.getState().toggleFocusMode();
          break;
        case '?':
          e.preventDefault();
          useUIStore.getState().openCheatSheet();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
};
