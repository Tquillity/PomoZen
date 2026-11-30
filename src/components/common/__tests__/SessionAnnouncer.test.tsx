import { describe, it, expect, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { SessionAnnouncer } from '../SessionAnnouncer';
import { getCompletionMessage } from '../../../utils/sessionAnnouncement';
import { events } from '../../../services/event.service';
import { useTimeStore } from '../../../store/useTimeStore';
import { useSettingsStore } from '../../../store/useSettingsStore';

describe('SessionAnnouncer', () => {
  beforeEach(() => {
    useTimeStore.setState({ pomodorosCompleted: 0 });
    useSettingsStore.setState({ autoStartBreaks: true, autoStartPomodoros: false });
  });

  it('renders a single polite status region', () => {
    render(<SessionAnnouncer />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toBeEmptyDOMElement();
  });

  it('announces pomodoro completion and the next break', () => {
    render(<SessionAnnouncer />);
    act(() => {
      events.emit('timer:complete', 'pomodoro');
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Pomodoro complete. Short break started.'
    );
  });

  it('announces a long break after the fourth pomodoro', () => {
    useTimeStore.setState({ pomodorosCompleted: 3 });
    render(<SessionAnnouncer />);
    act(() => {
      events.emit('timer:complete', 'pomodoro');
    });
    expect(screen.getByRole('status')).toHaveTextContent('Long break started.');
  });

  it('says the focus session is up next when it does not auto-start', () => {
    expect(getCompletionMessage('short', 'pomodoro', false)).toBe(
      'Short break complete. Focus session is up next.'
    );
  });
});
