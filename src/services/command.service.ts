/**
 * @fileoverview App-wide actions shared by the keyboard shortcuts, the
 * command palette and the mode switcher, so every entry point behaves the same.
 *
 * @module command.service
 */

import { useTimeStore } from '../store/useTimeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useUIStore } from '../store/useUIStore';
import { useLayoutStore } from '../store/useLayoutStore';
import { getDuration } from '../utils/timerDefaults';
import type { TimerMode } from '../types';
import { needsGiveUpConfirmation, requestReset, requestSkip, requestSwitch } from './focusActions';

export interface DirtySwitchRequest {
  targetMode: TimerMode;
  currentMode: TimerMode;
  wasRunning: boolean;
}

export type DirtySwitchHandler = (request: DirtySwitchRequest) => void;

/** Handlers owned by App (modal open state). */
export interface AppCommandHandlers {
  onDirtySwitch: DirtySwitchHandler;
  openSettings: () => void;
  openStats: () => void;
  openGuide: () => void;
}

export const NEW_TASK_INPUT_ID = 'new-task-input';

/**
 * Switch timer mode. A clean switch happens directly; when time has elapsed
 * or the timer runs, the timer is paused and `onDirtySwitch` asks the user to
 * confirm (the existing "switch mode?" flow). Without a handler a dirty
 * switch is refused. Returns false when nothing happened.
 */
export const requestModeSwitch = (
  targetMode: TimerMode,
  onDirtySwitch?: DirtySwitchHandler
): boolean => {
  const { mode, isRunning, timeLeft, countUpSeconds, overflowStartedAt, setMode, pauseTimer } =
    useTimeStore.getState();
  if (targetMode === mode) return false;

  // Commitment mode: "Give up this session?" replaces the switch dialog.
  if (needsGiveUpConfirmation()) {
    requestSwitch(targetMode);
    return true;
  }

  // An overflowing pomodoro is already recorded: switching just finishes it.
  const hasElapsed = mode === 'flow' ? countUpSeconds > 0 : timeLeft < getDuration(mode);
  const isDirty = overflowStartedAt === null && (isRunning || hasElapsed);
  if (!isDirty) {
    setMode(targetMode);
    return true;
  }

  if (!onDirtySwitch) return false;
  pauseTimer();
  onDirtySwitch({ targetMode, currentMode: mode, wasRunning: isRunning });
  return true;
};

export const toggleTimer = () => {
  const { isRunning, startTimer, pauseTimer } = useTimeStore.getState();
  if (isRunning) {
    pauseTimer();
    return;
  }
  const settings = useSettingsStore.getState();
  if (!settings.isAudioUnlocked) settings.unlockAudio();
  void startTimer();
};

/** Reset (asks first in commitment mode during focus). */
export const resetTimer = () => requestReset();

/**
 * Skip to the next scheduled session (same as the tray's "Skip"). In Flow it
 * stops the session (and proposes a break); in overflow it finishes.
 */
export const skipToNext = () => requestSkip();

/** Focus (and reveal) the add-task input. */
export const focusNewTaskInput = (): boolean => {
  const input = document.getElementById(NEW_TASK_INPUT_ID);
  if (!(input instanceof HTMLInputElement)) return false;
  input.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  input.focus();
  return true;
};

export const toggleFocusMode = () => useSettingsStore.getState().toggleFocusMode();

export const toggleZenSound = () => {
  const settings = useSettingsStore.getState();
  if (!settings.isAudioUnlocked) settings.unlockAudio();
  settings.toggleZenMode();
};

export const toggleSoundEffects = () => useSettingsStore.getState().toggleSound();

export interface PaletteCommand {
  id: string;
  label: string;
  keywords: readonly string[];
  /** Shortcut hint shown next to the label. */
  shortcut?: string;
  run: () => void;
}

interface CommandContext {
  isRunning: boolean;
  mode: TimerMode;
  zenModeEnabled: boolean;
  isFocusMode: boolean;
}

const MODE_LABELS: Record<TimerMode, string> = {
  pomodoro: 'Focus (pomodoro)',
  short: 'Short break',
  long: 'Long break',
  flow: 'Flow (count-up focus)',
};

const MODE_SHORTCUTS: Record<TimerMode, string> = { pomodoro: '1', short: '2', long: '3', flow: '4' };

/** The command palette's actions for the current state. */
export const buildCommands = (
  handlers: AppCommandHandlers,
  context: CommandContext
): PaletteCommand[] => {
  const modeCommands: PaletteCommand[] = (['pomodoro', 'short', 'long', 'flow'] as const)
    .filter((mode) => mode !== context.mode)
    .map((mode) => ({
      id: `mode-${mode}`,
      label: `Switch to ${MODE_LABELS[mode]}`,
      keywords: ['mode', mode, mode === 'pomodoro' || mode === 'flow' ? 'focus work stopwatch' : 'break rest'],
      shortcut: MODE_SHORTCUTS[mode],
      run: () => {
        requestModeSwitch(mode, handlers.onDirtySwitch);
      },
    }));

  return [
    {
      id: 'toggle',
      label: context.isRunning ? 'Pause timer' : 'Start timer',
      keywords: ['play', 'resume', 'stop', 'pause', 'start'],
      shortcut: 'Space',
      run: toggleTimer,
    },
    { id: 'reset', label: 'Reset timer', keywords: ['restart', 'clear'], shortcut: 'R', run: resetTimer },
    { id: 'skip', label: 'Skip to next session', keywords: ['next', 'forward'], shortcut: 'S', run: skipToNext },
    ...modeCommands,
    {
      id: 'new-task',
      label: 'New task',
      keywords: ['add', 'create', 'todo'],
      shortcut: 'N',
      run: () => {
        focusNewTaskInput();
      },
    },
    { id: 'settings', label: 'Open settings', keywords: ['preferences', 'options', 'config'], run: handlers.openSettings },
    { id: 'stats', label: 'Open stats', keywords: ['statistics', 'history', 'insights'], run: handlers.openStats },
    { id: 'guide', label: 'Open Pomodoro guide', keywords: ['help', 'technique', 'learn'], run: handlers.openGuide },
    {
      id: 'focus-mode',
      label: context.isFocusMode ? 'Turn focus mode off' : 'Turn focus mode on',
      keywords: ['focus', 'distraction', 'hide'],
      shortcut: 'F',
      run: toggleFocusMode,
    },
    {
      id: 'zen',
      label: context.zenModeEnabled ? 'Turn zen sound off' : 'Turn zen sound on',
      keywords: ['ambient', 'rain', 'noise', 'music', 'audio'],
      run: toggleZenSound,
    },
    {
      id: 'sound',
      label: 'Toggle sound effects',
      keywords: ['mute', 'audio', 'alarm'],
      shortcut: 'M',
      run: toggleSoundEffects,
    },
    {
      id: 'cheat-sheet',
      label: 'Show keyboard shortcuts',
      keywords: ['help', 'keys', 'hotkeys'],
      shortcut: '?',
      run: () => useUIStore.getState().openCheatSheet(),
    },
    {
      // Reachable even if a moved block (with its own reset button) is off-screen.
      id: 'reset-layout',
      label: 'Reset layout',
      keywords: ['blocks', 'move', 'position', 'restore'],
      run: () => useLayoutStore.getState().resetLayout(),
    },
  ];
};
