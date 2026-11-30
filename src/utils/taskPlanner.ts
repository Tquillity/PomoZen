/**
 * @fileoverview Pure helpers for the Today planner: day keys, carry-over of
 * unfinished tasks, reordering and the "finish at" estimate.
 *
 * @module taskPlanner
 */

import { format } from 'date-fns';
import type { Task, TimedMode, TimerMode } from '../types';

/** Local calendar day as `YYYY-MM-DD` (same format as the history keys). */
export const getDayKey = (now: number | Date = Date.now()): string =>
  format(now, 'yyyy-MM-dd');

/** Tasks shown in today's planner (archived ones are hidden). */
export const getVisibleTasks = (tasks: Task[]): Task[] =>
  tasks.filter((task) => !task.archived);

export interface RolloverResult {
  tasks: Task[];
  changed: boolean;
}

/**
 * Bring the task list up to `today`:
 * - tasks without a day (legacy data) are planned for today;
 * - unfinished tasks from an earlier day move to today, marked carried over;
 * - completed tasks from an earlier day are archived (hidden, kept for insights).
 *
 * Returns the same array instance when nothing changed.
 */
export const rolloverTasks = (tasks: Task[], today: string): RolloverResult => {
  let changed = false;
  const next = tasks.map((task) => {
    if (task.archived) return task;

    if (!task.plannedFor) {
      changed = true;
      return { ...task, plannedFor: today };
    }

    if (task.plannedFor >= today) return task;

    changed = true;
    if (task.completed) {
      return { ...task, archived: true };
    }
    return { ...task, plannedFor: today, carriedOver: true };
  });

  return changed ? { tasks: next, changed } : { tasks, changed };
};

/**
 * Move the visible task `id` to position `toIndex` among the visible tasks.
 * Archived tasks keep their relative order at the start of the array.
 * Returns the original array when the move is a no-op.
 */
export const reorderTasks = (tasks: Task[], id: string, toIndex: number): Task[] => {
  const visible = getVisibleTasks(tasks);
  const fromIndex = visible.findIndex((task) => task.id === id);
  if (fromIndex === -1) return tasks;

  const target = Math.min(visible.length - 1, Math.max(0, toIndex));
  if (target === fromIndex) return tasks;

  const reordered = [...visible];
  const [moved] = reordered.splice(fromIndex, 1);
  reordered.splice(target, 0, moved);

  const archived = tasks.filter((task) => task.archived);
  return [...archived, ...reordered];
};

/** Estimated pomodoros still to do across today's unfinished tasks. */
export const getRemainingPomodoros = (tasks: Task[]): number =>
  getVisibleTasks(tasks).reduce(
    (sum, task) =>
      task.completed ? sum : sum + Math.max(0, task.estPomodoros - task.actPomodoros),
    0
  );

export interface FinishEstimateInput {
  /** Pomodoros left to do (see `getRemainingPomodoros`). */
  remainingPomodoros: number;
  /** Durations in minutes. */
  durations: Record<TimedMode, number>;
  /** Pomodoros before a long break. */
  longBreakInterval: number;
  /** Pomodoros completed in the timer's cycle counter. */
  pomodorosCompleted: number;
  /** Current timer mode. */
  mode: TimerMode;
  /** Seconds left in the current session. */
  timeLeft: number;
  /** Wall clock in ms. */
  now: number;
}

/**
 * When today's plan would be done if the user keeps going without pauses.
 *
 * The current session counts first: a running/paused pomodoro is the first of
 * the remaining pomodoros (with `timeLeft` seconds), a break is finished
 * before the next pomodoro starts. Breaks follow the long-break cycle; no
 * break is added after the last pomodoro. Returns null when nothing is left.
 */
export const estimateFinishTime = ({
  remainingPomodoros,
  durations,
  longBreakInterval,
  pomodorosCompleted,
  mode,
  timeLeft,
  now,
}: FinishEstimateInput): number | null => {
  if (remainingPomodoros <= 0) return null;

  const interval = Math.max(1, longBreakInterval);
  let seconds = 0;
  let completed = pomodorosCompleted;

  if (mode !== 'pomodoro') {
    seconds += Math.max(0, timeLeft);
  }

  for (let i = 0; i < remainingPomodoros; i += 1) {
    const isCurrent = i === 0 && mode === 'pomodoro';
    seconds += isCurrent ? Math.max(0, timeLeft) : durations.pomodoro * 60;

    if (i < remainingPomodoros - 1) {
      const breakMode = (completed + 1) % interval === 0 ? 'long' : 'short';
      seconds += durations[breakMode] * 60;
    }
    completed += 1;
  }

  return now + seconds * 1000;
};

/** `HH:MM`, with a day hint when the estimate is not today. */
export const formatFinishTime = (finishAt: number, now: number): string => {
  const time = format(finishAt, 'HH:mm');
  const dayDiff = Math.round(
    (new Date(getDayKey(finishAt)).getTime() - new Date(getDayKey(now)).getTime()) /
      86_400_000
  );
  if (dayDiff <= 0) return time;
  if (dayDiff === 1) return `${time} tomorrow`;
  return `${time} (+${dayDiff} days)`;
};

/** Screen-reader announcement after a task moved. */
export const formatMoveAnnouncement = (title: string, position: number, total: number) =>
  `Moved ${title} to position ${position} of ${total}.`;

/**
 * Drop position while dragging: the number of other rows whose vertical
 * midpoint is above the pointer. `midpoints` excludes the dragged row, so the
 * result is the target index for `reorderTasks`.
 */
export const getDropIndex = (midpoints: readonly number[], clientY: number): number =>
  midpoints.filter((mid) => mid < clientY).length;
