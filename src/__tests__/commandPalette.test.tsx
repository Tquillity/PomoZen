import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { CommandPalette } from '../components/common/CommandPalette';
import { useUIStore } from '../store/useUIStore';
import { useTimeStore } from '../store/useTimeStore';
import { fuzzyFilter, fuzzyScore } from '../utils/fuzzyMatch';
import type { AppCommandHandlers } from '../services/command.service';

describe('fuzzyFilter', () => {
  const items = [
    { label: 'Start timer', keywords: ['play'] },
    { label: 'Reset timer' },
    { label: 'Open settings', keywords: ['preferences'] },
    { label: 'Open stats' },
  ];

  it('keeps all items in order for an empty query', () => {
    expect(fuzzyFilter(items, '  ')).toEqual(items);
  });

  it('matches subsequences and ranks word starts higher', () => {
    expect(fuzzyFilter(items, 'ost').map((i) => i.label)[0]).toBe('Open stats');
    expect(fuzzyFilter(items, 'sett').map((i) => i.label)[0]).toBe('Open settings');
    expect(fuzzyFilter(items, 'opst').map((i) => i.label)).not.toContain('Reset timer');
    expect(fuzzyScore('xyz', 'Start timer')).toBeNull();
  });

  it('matches keywords', () => {
    expect(fuzzyFilter(items, 'pref').map((i) => i.label)).toEqual(['Open settings']);
    expect(fuzzyFilter(items, 'play').map((i) => i.label)).toEqual(['Start timer']);
  });
});

describe('CommandPalette', () => {
  let handlers: AppCommandHandlers;

  const openPalette = () => {
    act(() => useUIStore.getState().openCommandPalette());
    return screen.getByRole('combobox', { name: 'Search commands' });
  };

  beforeEach(() => {
    handlers = {
      onDirtySwitch: vi.fn(),
      openSettings: vi.fn(),
      openStats: vi.fn(),
      openGuide: vi.fn(),
    };
    useUIStore.setState({ isCommandPaletteOpen: false, isCheatSheetOpen: false });
    useTimeStore.setState({ isRunning: false, mode: 'pomodoro', timeLeft: 1500 });
  });

  afterEach(() => {
    act(() => useUIStore.getState().closeCommandPalette());
  });

  it('renders an accessible combobox dialog listing actions', () => {
    render(<CommandPalette handlers={handlers} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const input = openPalette();

    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-expanded', 'true');
    const options = screen.getAllByRole('option');
    expect(options[0]).toHaveTextContent('Start timer');
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
    expect(input).toHaveAttribute('aria-activedescendant', options[0].id);
    expect(screen.getByRole('option', { name: /Open settings/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Switch to Short break/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Switch to Focus/ })).not.toBeInTheDocument();
  });

  it('filters as you type', () => {
    render(<CommandPalette handlers={handlers} />);
    const input = openPalette();
    fireEvent.change(input, { target: { value: 'stats' } });
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('Open stats');

    fireEvent.change(input, { target: { value: 'qqqq' } });
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText('No matching commands.')).toBeInTheDocument();
  });

  it('navigates with the arrow keys (wrapping) and runs with Enter', () => {
    render(<CommandPalette handlers={handlers} />);
    const input = openPalette();
    fireEvent.change(input, { target: { value: 'open' } });
    const labels = screen.getAllByRole('option').map((o) => o.textContent);
    expect(labels.slice(0, 3)).toEqual(['Open settings', 'Open stats', 'Open Pomodoro guide']);

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    const options = screen.getAllByRole('option');
    expect(options[options.length - 1]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(handlers.openStats).toHaveBeenCalledTimes(1);
    expect(useUIStore.getState().isCommandPaletteOpen).toBe(false);
  });

  it('closes on Escape and restores focus to the trigger', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();

    render(<CommandPalette handlers={handlers} />);
    const input = openPalette();
    expect(input).toHaveFocus();
    fireEvent.keyDown(input, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    trigger.remove();
  });

  it('runs a command when an option is clicked', () => {
    const startTimer = vi.fn();
    useTimeStore.setState({ startTimer });
    render(<CommandPalette handlers={handlers} />);
    openPalette();
    fireEvent.click(screen.getByRole('option', { name: /Start timer/ }));
    expect(startTimer).toHaveBeenCalled();
  });

  it('switches mode through the confirmation flow mid-session', () => {
    const pauseTimer = vi.fn();
    useTimeStore.setState({ isRunning: true, timeLeft: 900, pauseTimer });
    render(<CommandPalette handlers={handlers} />);
    const input = openPalette();
    fireEvent.change(input, { target: { value: 'long break' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(pauseTimer).toHaveBeenCalled();
    expect(handlers.onDirtySwitch).toHaveBeenCalledWith({
      targetMode: 'long',
      currentMode: 'pomodoro',
      wasRunning: true,
    });
  });
});
