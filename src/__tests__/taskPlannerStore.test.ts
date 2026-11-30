import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { migrateTaskState, useTaskStore } from '../store/useTaskStore';
import type { Task } from '../types';

const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id,
  title: id,
  completed: false,
  estPomodoros: 1,
  actPomodoros: 0,
  plannedFor: '2026-11-30',
  ...extra,
});

const visibleIds = () =>
  useTaskStore.getState().tasks.filter((t) => !t.archived).map((t) => t.id);

describe('Today planner store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 30, 10, 0));
    useTaskStore.setState({ tasks: [task('a'), task('b'), task('c')], activeTaskId: null });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('plans new tasks for today', () => {
    useTaskStore.getState().addTask('New', 2);
    expect(useTaskStore.getState().tasks.at(-1)?.plannedFor).toBe('2026-11-30');
  });

  it('moves tasks to an index and by a step', () => {
    useTaskStore.getState().moveTask('c', 0);
    expect(visibleIds()).toEqual(['c', 'a', 'b']);
    useTaskStore.getState().moveTaskBy('c', 1);
    expect(visibleIds()).toEqual(['a', 'c', 'b']);
    useTaskStore.getState().moveTaskBy('b', 1);
    expect(visibleIds()).toEqual(['a', 'c', 'b']);
  });

  it('carries unfinished tasks to the next day and archives completed ones', () => {
    useTaskStore.setState({
      tasks: [task('open'), task('done', { completed: true })],
      activeTaskId: 'done',
    });
    vi.setSystemTime(new Date(2026, 11, 1, 0, 5));
    useTaskStore.getState().rolloverToDay();

    const [open, done] = useTaskStore.getState().tasks;
    expect(open).toMatchObject({ plannedFor: '2026-12-01', carriedOver: true });
    expect(done).toMatchObject({ archived: true, completed: true });
    expect(useTaskStore.getState().activeTaskId).toBeNull();
  });

  it('keeps archived tasks when clearing completed ones', () => {
    useTaskStore.setState({
      tasks: [
        task('old', { completed: true, archived: true, plannedFor: '2026-11-01' }),
        task('today-done', { completed: true }),
        task('open'),
      ],
    });
    useTaskStore.getState().clearCompletedTasks();
    expect(useTaskStore.getState().tasks.map((t) => t.id)).toEqual(['old', 'open']);
  });

  it('migrates v0 tasks to have a planned day', () => {
    const migrated = migrateTaskState(
      { tasks: [{ id: 'x', title: 'x', completed: false, estPomodoros: 1, actPomodoros: 0 }] },
      0
    ) as { tasks: Task[] };
    expect(migrated.tasks[0].plannedFor).toBe('2026-11-30');
  });

  it('rolls over on rehydration after a day change', async () => {
    localStorage.setItem(
      'pomo-tasks-storage',
      JSON.stringify({
        state: { tasks: [task('y', { plannedFor: '2026-11-29' })], activeTaskId: 'y' },
        version: 1,
      })
    );
    await useTaskStore.persist.rehydrate();
    const [y] = useTaskStore.getState().tasks;
    expect(y).toMatchObject({ plannedFor: '2026-11-30', carriedOver: true });
    expect(useTaskStore.getState().activeTaskId).toBe('y');
    localStorage.clear();
  });
});
