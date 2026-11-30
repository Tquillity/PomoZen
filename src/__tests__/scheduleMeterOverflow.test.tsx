import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ScheduleMeter } from '../components/timer/ScheduleMeter';
import { useTimeStore } from '../store/useTimeStore';
import { useSettingsStore } from '../store/useSettingsStore';

describe('ScheduleMeter during overtime', () => {
  beforeEach(() => {
    useSettingsStore.setState({ longBreakInterval: 4 });
  });

  it('keeps showing the finished pomodoro as current while it overflows', () => {
    // The 4th pomodoro just hit 00:00: it is already counted, but still on screen.
    useTimeStore.setState({ mode: 'pomodoro', pomodorosCompleted: 4, timeLeft: 0, overflowStartedAt: Date.now() });
    render(<ScheduleMeter />);
    expect(screen.getByLabelText(/Pomodoro 4 of 4/)).toBeInTheDocument();
  });

  it('shows the next pomodoro once overtime is over', () => {
    useTimeStore.setState({ mode: 'pomodoro', pomodorosCompleted: 3, timeLeft: 1500, overflowStartedAt: null });
    render(<ScheduleMeter />);
    expect(screen.getByLabelText(/Pomodoro 4 of 4/)).toBeInTheDocument();
  });
});
