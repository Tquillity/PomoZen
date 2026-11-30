import { describe, expect, it } from 'vitest';
import type { Task } from '../types';
import {
  estimateFinishTime,
  formatFinishTime,
  getDropIndex,
  getRemainingPomodoros,
  getVisibleTasks,
  reorderTasks,
  rolloverTasks,
} from '../utils/taskPlanner';

const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id,
  title: id,
  completed: false,
  estPomodoros: 1,
  actPomodoros: 0,
  plannedFor: '2026-11-29',
  ...extra,
});

const DURATIONS = { pomodoro: 25, short: 5, long: 15 };

describe('rolloverTasks', () => {
  it('carries unfinished tasks over and archives completed ones', () => {
    const { tasks, changed } = rolloverTasks(
      [task('open'), task('done', { completed: true }), task('today', { plannedFor: '2026-11-30' })],
      '2026-11-30'
    );
    expect(changed).toBe(true);
    expect(tasks[0]).toMatchObject({ plannedFor: '2026-11-30', carriedOver: true });
    expect(tasks[1]).toMatchObject({ archived: true, plannedFor: '2026-11-29' });
    expect(tasks[2].carriedOver).toBeUndefined();
    expect(getVisibleTasks(tasks).map((t) => t.id)).toEqual(['open', 'today']);
  });

  it('plans legacy tasks without a day for today, without marking them carried over', () => {
    const { tasks } = rolloverTasks([task('legacy', { plannedFor: undefined })], '2026-11-30');
    expect(tasks[0].plannedFor).toBe('2026-11-30');
    expect(tasks[0].carriedOver).toBeUndefined();
  });

  it('returns the same array when nothing changes', () => {
    const input = [task('a', { plannedFor: '2026-11-30' }), task('b', { archived: true, completed: true })];
    const result = rolloverTasks(input, '2026-11-30');
    expect(result.changed).toBe(false);
    expect(result.tasks).toBe(input);
  });
});

describe('reorderTasks', () => {
  const list = [task('a'), task('x', { archived: true, completed: true }), task('b'), task('c')];

  it('moves a task among the visible tasks and keeps archived ones', () => {
    const next = reorderTasks(list, 'c', 0);
    expect(getVisibleTasks(next).map((t) => t.id)).toEqual(['c', 'a', 'b']);
    expect(next.some((t) => t.id === 'x')).toBe(true);
  });

  it('clamps the target and returns the same array for no-ops', () => {
    expect(getVisibleTasks(reorderTasks(list, 'a', 99)).map((t) => t.id)).toEqual(['b', 'c', 'a']);
    expect(reorderTasks(list, 'a', -5)).toBe(list);
    expect(reorderTasks(list, 'missing', 1)).toBe(list);
  });
});

describe('getDropIndex', () => {
  it('counts the rows above the pointer', () => {
    expect(getDropIndex([10, 50, 90], 0)).toBe(0);
    expect(getDropIndex([10, 50, 90], 60)).toBe(2);
    expect(getDropIndex([10, 50, 90], 200)).toBe(3);
  });
});

describe('getRemainingPomodoros', () => {
  it('sums the unfinished estimate of visible, open tasks', () => {
    expect(
      getRemainingPomodoros([
        task('a', { estPomodoros: 3, actPomodoros: 1 }),
        task('b', { estPomodoros: 2, actPomodoros: 5 }),
        task('c', { estPomodoros: 4, completed: true }),
        task('d', { estPomodoros: 4, archived: true }),
      ])
    ).toBe(2);
  });
});

describe('estimateFinishTime', () => {
  const now = new Date(2026, 10, 30, 9, 0, 0).getTime();
  const base = {
    durations: DURATIONS,
    longBreakInterval: 4,
    pomodorosCompleted: 0,
    mode: 'pomodoro' as const,
    timeLeft: 25 * 60,
    now,
  };
  const minutes = (finish: number | null) => (finish === null ? null : (finish - now) / 60_000);

  it('returns null when nothing is left', () => {
    expect(estimateFinishTime({ ...base, remainingPomodoros: 0 })).toBeNull();
  });

  it('adds short breaks between pomodoros but not after the last one', () => {
    // 3 x 25 + 2 x 5
    expect(minutes(estimateFinishTime({ ...base, remainingPomodoros: 3 }))).toBe(85);
  });

  it('follows the long-break cycle', () => {
    // 5 pomodoros: P S P S P S P L P = 125 + 3*5 + 15
    expect(minutes(estimateFinishTime({ ...base, remainingPomodoros: 5 }))).toBe(155);
    // Interval 2: P S P L P = 75 + 5 + 15
    expect(
      minutes(estimateFinishTime({ ...base, remainingPomodoros: 3, longBreakInterval: 2 }))
    ).toBe(95);
  });

  it('uses the time left in the current pomodoro and the cycle position', () => {
    // 10 min left in pomodoro #4 of the cycle -> long break next
    expect(
      minutes(
        estimateFinishTime({ ...base, remainingPomodoros: 2, pomodorosCompleted: 3, timeLeft: 600 })
      )
    ).toBe(10 + 15 + 25);
  });

  it('finishes the current break first', () => {
    expect(
      minutes(estimateFinishTime({ ...base, remainingPomodoros: 1, mode: 'short', timeLeft: 120 }))
    ).toBe(27);
  });
});

describe('formatFinishTime', () => {
  it('shows HH:MM and a day hint past midnight', () => {
    const now = new Date(2026, 10, 30, 22, 0).getTime();
    expect(formatFinishTime(new Date(2026, 10, 30, 23, 5).getTime(), now)).toBe('23:05');
    expect(formatFinishTime(new Date(2026, 11, 1, 1, 30).getTime(), now)).toBe('01:30 tomorrow');
  });
});
