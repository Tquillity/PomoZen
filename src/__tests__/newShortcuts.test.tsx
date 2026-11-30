import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useTimeStore } from '../store/useTimeStore';
import { useUIStore } from '../store/useUIStore';
import { useSettingsStore } from '../store/useSettingsStore';

describe('new keyboard shortcuts', () => {
  const setMode = vi.fn();
  const pauseTimer = vi.fn();
  const switchModeWithSkip = vi.fn();

  const press = (init: KeyboardEventInit) => {
    const event = new KeyboardEvent('keydown', { cancelable: true, ...init });
    window.dispatchEvent(event);
    return event;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useSettingsStore.setState({ longBreakInterval: 4, durations: { pomodoro: 25, short: 5, long: 15 } });
    useTimeStore.setState({
      isRunning: false,
      mode: 'pomodoro',
      timeLeft: 1500,
      pomodorosCompleted: 0,
      setMode,
      pauseTimer,
      switchModeWithSkip,
    });
    useUIStore.setState({ isCommandPaletteOpen: false, isCheatSheetOpen: false });
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('opens the command palette with Ctrl+K and Cmd+K, even while typing', () => {
    renderHook(() => useKeyboardShortcuts());
    const event = press({ key: 'k', ctrlKey: true });
    expect(event.defaultPrevented).toBe(true);
    expect(useUIStore.getState().isCommandPaletteOpen).toBe(true);

    useUIStore.setState({ isCommandPaletteOpen: false });
    const input = document.body.appendChild(document.createElement('input'));
    input.focus();
    press({ key: 'K', metaKey: true });
    expect(useUIStore.getState().isCommandPaletteOpen).toBe(true);
  });

  it('does not open the palette over another dialog, or for other combos', () => {
    renderHook(() => useKeyboardShortcuts());
    press({ key: 'k', ctrlKey: true, shiftKey: true });
    press({ key: 'k', ctrlKey: true, altKey: true });
    press({ key: 'k' });
    expect(useUIStore.getState().isCommandPaletteOpen).toBe(false);

    const dialog = document.body.appendChild(document.createElement('div'));
    dialog.setAttribute('role', 'dialog');
    press({ key: 'k', ctrlKey: true });
    expect(useUIStore.getState().isCommandPaletteOpen).toBe(false);
  });

  it('N focuses the add-task input without typing into it', () => {
    renderHook(() => useKeyboardShortcuts());
    const input = document.body.appendChild(document.createElement('input'));
    input.id = 'new-task-input';
    const event = press({ key: 'n' });
    expect(input).toHaveFocus();
    expect(event.defaultPrevented).toBe(true);
  });

  it('S skips to the next scheduled session', () => {
    renderHook(() => useKeyboardShortcuts());
    press({ key: 's' });
    expect(switchModeWithSkip).toHaveBeenCalledWith('short');

    useTimeStore.setState({ mode: 'pomodoro', pomodorosCompleted: 3 });
    press({ key: 'S' });
    expect(switchModeWithSkip).toHaveBeenLastCalledWith('long');
  });

  it('1/2/3 switch mode directly when the timer is untouched', () => {
    renderHook(() => useKeyboardShortcuts({ onDirtySwitch: vi.fn() }));
    press({ key: '2' });
    expect(setMode).toHaveBeenCalledWith('short');
    press({ key: '1' });
    expect(setMode).toHaveBeenCalledTimes(1);
  });

  it('1/2/3 go through the switch-mode confirmation mid-session', () => {
    const onDirtySwitch = vi.fn();
    useTimeStore.setState({ isRunning: true, timeLeft: 1000 });
    renderHook(() => useKeyboardShortcuts({ onDirtySwitch }));
    press({ key: '3' });
    expect(pauseTimer).toHaveBeenCalled();
    expect(setMode).not.toHaveBeenCalled();
    expect(onDirtySwitch).toHaveBeenCalledWith({ targetMode: 'long', currentMode: 'pomodoro', wasRunning: true });
  });

  it('refuses a mid-session switch when there is no confirmation handler', () => {
    useTimeStore.setState({ isRunning: true, timeLeft: 1000 });
    renderHook(() => useKeyboardShortcuts());
    press({ key: '2' });
    expect(pauseTimer).not.toHaveBeenCalled();
    expect(setMode).not.toHaveBeenCalled();
  });

  it('? opens the cheat sheet', () => {
    renderHook(() => useKeyboardShortcuts());
    press({ key: '?', shiftKey: true });
    expect(useUIStore.getState().isCheatSheetOpen).toBe(true);
  });

  it('ignores the new letter shortcuts while typing', () => {
    renderHook(() => useKeyboardShortcuts());
    document.body.appendChild(document.createElement('textarea')).focus();
    press({ key: 's' });
    press({ key: '2' });
    press({ key: '?' });
    expect(switchModeWithSkip).not.toHaveBeenCalled();
    expect(setMode).not.toHaveBeenCalled();
    expect(useUIStore.getState().isCheatSheetOpen).toBe(false);
  });
});
