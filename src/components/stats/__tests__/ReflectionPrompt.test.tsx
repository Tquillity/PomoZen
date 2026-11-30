import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ReflectionPrompt, REFLECTION_AUTO_DISMISS_MS } from '../ReflectionPrompt';
import { useSessionStore } from '../../../store/useSessionStore';

describe('ReflectionPrompt', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useSessionStore.setState({
      sessions: [{ id: 's1', start: Date.now() - 1500_000, end: Date.now(), mode: 'pomodoro', durationSec: 1500, outcome: 'completed' }],
      pendingReflectionId: 's1',
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing without a pending session', () => {
    useSessionStore.setState({ pendingReflectionId: null });
    const { container } = render(<ReflectionPrompt />);
    expect(container).toBeEmptyDOMElement();
  });

  it('auto-dismisses after the timeout', () => {
    render(<ReflectionPrompt />);
    expect(screen.getByRole('region', { name: 'Session reflection' })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(REFLECTION_AUTO_DISMISS_MS);
    });
    expect(useSessionStore.getState().pendingReflectionId).toBeNull();
    expect(screen.queryByRole('region', { name: 'Session reflection' })).not.toBeInTheDocument();
  });

  it('pauses the timeout while focused, saves rating and note', () => {
    render(<ReflectionPrompt />);
    const focused = screen.getByRole('button', { name: 'Focused' });
    fireEvent.focus(focused);
    fireEvent.click(focused);
    act(() => {
      vi.advanceTimersByTime(REFLECTION_AUTO_DISMISS_MS * 2);
    });
    expect(useSessionStore.getState().sessions[0].rating).toBe('focused');
    expect(useSessionStore.getState().pendingReflectionId).toBe('s1');

    fireEvent.change(screen.getByLabelText('Optional note'), { target: { value: 'Deep flow' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(useSessionStore.getState().sessions[0]).toMatchObject({ rating: 'focused', note: 'Deep flow' });
    expect(useSessionStore.getState().pendingReflectionId).toBeNull();
  });
});
