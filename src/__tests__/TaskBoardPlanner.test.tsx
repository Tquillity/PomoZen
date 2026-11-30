import { beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { TaskBoard } from '../components/TaskBoard';
import { useTaskStore } from '../store/useTaskStore';
import { useTimeStore } from '../store/useTimeStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { getDayKey } from '../utils/taskPlanner';
import type { Task } from '../types';

const today = getDayKey();
const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id,
  title: id,
  completed: false,
  estPomodoros: 1,
  actPomodoros: 0,
  plannedFor: today,
  ...extra,
});

const titles = () =>
  useTaskStore.getState().tasks.filter((t) => !t.archived).map((t) => t.title);

describe('TaskBoard Today planner', () => {
  beforeEach(() => {
    useTaskStore.setState({
      tasks: [task('Alpha'), task('Beta'), task('Gamma')],
      activeTaskId: null,
    });
    useTimeStore.setState({ mode: 'pomodoro', timeLeft: 1500, isRunning: false, pomodorosCompleted: 0 });
    useSettingsStore.setState({ durations: { pomodoro: 25, short: 5, long: 15 }, longBreakInterval: 4 });
  });

  it('reorders with Alt+Arrow keys, keeps focus and announces the move', () => {
    render(<TaskBoard />);
    const select = screen.getByRole('button', { name: /Task: Alpha/ });
    select.focus();

    fireEvent.keyDown(select, { key: 'ArrowDown', altKey: true });
    expect(titles()).toEqual(['Beta', 'Alpha', 'Gamma']);
    expect(screen.getByRole('button', { name: /Task: Alpha/ })).toHaveFocus();
    expect(screen.getByText('Moved Alpha to position 2 of 3.')).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('button', { name: /Task: Alpha/ }), { key: 'ArrowUp', altKey: true });
    expect(titles()).toEqual(['Alpha', 'Beta', 'Gamma']);

    // Plain arrows on a row do nothing.
    fireEvent.keyDown(screen.getByRole('button', { name: /Task: Alpha/ }), { key: 'ArrowDown' });
    expect(titles()).toEqual(['Alpha', 'Beta', 'Gamma']);
  });

  it('reorders with the move buttons and the drag handle keys', () => {
    render(<TaskBoard />);
    fireEvent.click(screen.getByRole('button', { name: 'Move Gamma up' }));
    expect(titles()).toEqual(['Alpha', 'Gamma', 'Beta']);

    fireEvent.click(screen.getByRole('button', { name: 'Move Alpha up' }));
    expect(titles()).toEqual(['Alpha', 'Gamma', 'Beta']);

    fireEvent.keyDown(screen.getByRole('button', { name: /Reorder Alpha/ }), { key: 'ArrowDown' });
    expect(titles()).toEqual(['Gamma', 'Alpha', 'Beta']);
  });

  it('reorders by dragging the handle', () => {
    render(<TaskBoard />);
    const rows = screen.getAllByRole('listitem');
    rows.forEach((row, index) => {
      const card = row.firstElementChild as HTMLElement;
      card.getBoundingClientRect = () =>
        ({ top: index * 50, height: 40, bottom: index * 50 + 40, left: 0, right: 0, width: 0, x: 0, y: index * 50, toJSON: () => ({}) }) as DOMRect;
    });

    const handle = screen.getByRole('button', { name: /Reorder Alpha/ });
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientY: 10 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientY: 130 });
    fireEvent.pointerUp(handle, { pointerId: 1, clientY: 130 });
    expect(titles()).toEqual(['Beta', 'Gamma', 'Alpha']);
  });

  it('shows the finish estimate and the carried-over marker, hides archived tasks', () => {
    useTaskStore.setState({
      tasks: [
        task('Old done', { completed: true, archived: true, plannedFor: '2020-01-01' }),
        task('Leftover', { carriedOver: true, estPomodoros: 2 }),
        task('Fresh'),
      ],
    });
    render(<TaskBoard />);
    expect(screen.queryByText('Old done')).not.toBeInTheDocument();
    expect(screen.getByText('Carried over')).toBeInTheDocument();
    expect(screen.getByText(/Finish at \d{2}:\d{2}/)).toBeInTheDocument();
    expect(screen.getByText(/3 pomodoros left/)).toBeInTheDocument();
  });

  it('carries yesterday’s unfinished tasks over on mount', () => {
    useTaskStore.setState({ tasks: [task('Yesterday', { plannedFor: '2020-01-01' })] });
    render(<TaskBoard />);
    act(() => {});
    expect(useTaskStore.getState().tasks[0]).toMatchObject({ plannedFor: today, carriedOver: true });
    expect(screen.getByText('Carried over')).toBeInTheDocument();
  });
});
