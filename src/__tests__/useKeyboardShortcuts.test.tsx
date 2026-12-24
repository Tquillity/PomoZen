import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { useTimeStore } from '../store/useTimeStore';
import { useSettingsStore } from '../store/useSettingsStore';

describe('useKeyboardShortcuts', () => {
  const mockStartTimer = vi.fn();
  const mockPauseTimer = vi.fn();
  const mockResetTimer = vi.fn();
  const mockToggleSound = vi.fn();
  const mockToggleFocusMode = vi.fn();

  const press = (init: KeyboardEventInit) => {
    const event = new KeyboardEvent('keydown', { cancelable: true, ...init });
    window.dispatchEvent(event);
    return event;
  };

  const mount = (el: HTMLElement) => {
    document.body.appendChild(el);
    return el;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useTimeStore.setState({
      isRunning: false,
      startTimer: mockStartTimer,
      pauseTimer: mockPauseTimer,
      resetTimer: mockResetTimer,
    });
    useSettingsStore.setState({
      toggleSound: mockToggleSound,
      toggleFocusMode: mockToggleFocusMode,
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('should start timer on space when not running', () => {
    renderHook(() => useKeyboardShortcuts());
    press({ key: ' ' });
    expect(mockStartTimer).toHaveBeenCalled();
  });

  it('unlocks audio when space starts the timer, like the Start button', () => {
    const unlockAudio = vi.fn();
    useSettingsStore.setState({ isAudioUnlocked: false, unlockAudio });
    renderHook(() => useKeyboardShortcuts());
    press({ key: ' ' });
    expect(unlockAudio).toHaveBeenCalled();
    expect(mockStartTimer).toHaveBeenCalled();
  });

  it('should pause timer on space when running', () => {
    useTimeStore.setState({ isRunning: true });
    renderHook(() => useKeyboardShortcuts());
    press({ key: ' ' });
    expect(mockPauseTimer).toHaveBeenCalled();
  });

  it('reads the latest running state at key-press time', () => {
    renderHook(() => useKeyboardShortcuts());
    useTimeStore.setState({ isRunning: true });
    press({ key: ' ' });
    expect(mockPauseTimer).toHaveBeenCalled();
    expect(mockStartTimer).not.toHaveBeenCalled();
  });

  it('should reset timer on r key', () => {
    renderHook(() => useKeyboardShortcuts());
    press({ key: 'r' });
    expect(mockResetTimer).toHaveBeenCalled();
  });

  it('should toggle sound on m key', () => {
    renderHook(() => useKeyboardShortcuts());
    press({ key: 'm' });
    expect(mockToggleSound).toHaveBeenCalled();
  });

  it('should toggle focus mode on f key', () => {
    renderHook(() => useKeyboardShortcuts());
    press({ key: 'F' });
    expect(mockToggleFocusMode).toHaveBeenCalled();
  });

  it('should ignore shortcuts when in input field', () => {
    renderHook(() => useKeyboardShortcuts());
    mount(document.createElement('input')).focus();
    press({ key: ' ' });
    press({ key: 'r' });
    expect(mockStartTimer).not.toHaveBeenCalled();
    expect(mockResetTimer).not.toHaveBeenCalled();
  });

  it('should ignore shortcuts when in textarea', () => {
    renderHook(() => useKeyboardShortcuts());
    mount(document.createElement('textarea')).focus();
    press({ key: 'r' });
    expect(mockResetTimer).not.toHaveBeenCalled();
  });

  it('lets a focused button handle Space and Enter natively', () => {
    renderHook(() => useKeyboardShortcuts());
    mount(document.createElement('button')).focus();
    const event = press({ key: ' ' });
    press({ key: 'Enter' });
    expect(mockStartTimer).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('keeps letter shortcuts working while a button has focus', () => {
    renderHook(() => useKeyboardShortcuts());
    mount(document.createElement('button')).focus();
    press({ key: 'r' });
    press({ key: 'm' });
    press({ key: 'f' });
    expect(mockResetTimer).toHaveBeenCalledTimes(1);
    expect(mockToggleSound).toHaveBeenCalledTimes(1);
    expect(mockToggleFocusMode).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ctrlKey'],
    ['metaKey'],
    ['altKey'],
  ] as const)('ignores shortcuts while %s is held', (modifier) => {
    renderHook(() => useKeyboardShortcuts());
    press({ key: 'r', [modifier]: true });
    press({ key: 'f', [modifier]: true });
    expect(mockResetTimer).not.toHaveBeenCalled();
    expect(mockToggleFocusMode).not.toHaveBeenCalled();
  });

  it('ignores auto-repeated key events', () => {
    renderHook(() => useKeyboardShortcuts());
    press({ key: ' ', repeat: true });
    press({ key: 'm', repeat: true });
    expect(mockStartTimer).not.toHaveBeenCalled();
    expect(mockToggleSound).not.toHaveBeenCalled();
  });

  it('ignores shortcuts while a modal dialog is open', () => {
    renderHook(() => useKeyboardShortcuts());
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    mount(dialog);

    press({ key: ' ' });
    press({ key: 'r' });
    expect(mockStartTimer).not.toHaveBeenCalled();
    expect(mockResetTimer).not.toHaveBeenCalled();

    dialog.remove();
    press({ key: 'r' });
    expect(mockResetTimer).toHaveBeenCalledTimes(1);
  });

  it('should cleanup event listener on unmount', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const { unmount } = renderHook(() => useKeyboardShortcuts());
    unmount();
    expect(removeSpy).toHaveBeenCalledWith('keydown', expect.any(Function));
    removeSpy.mockRestore();
  });
});
