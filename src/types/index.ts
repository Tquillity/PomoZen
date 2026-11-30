export type TimerMode = 'pomodoro' | 'short' | 'long';

export interface DailyStats {
  pomodoro: number;
  short: number;
  long: number;
}

export type HistoryByDate = Record<string, DailyStats>;

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  estPomodoros: number;
  actPomodoros: number; // Actual pomodoros spent
  /** Ids of tags (projects) assigned to the task. Optional: added in task store v1. */
  tagIds?: string[];
}


export type SessionOutcome = 'completed' | 'abandoned' | 'skipped';

export type SessionRating = 'focused' | 'so-so' | 'distracted';

/**
 * One timer session (focus or break) in the on-device session log.
 * `durationSec` is the time actually spent running (pauses excluded).
 */
export interface SessionRecord {
  id: string;
  /** Wall-clock start (ms). For a paused session this is the first start. */
  start: number;
  /** Wall-clock end (ms). */
  end: number;
  mode: TimerMode;
  durationSec: number;
  outcome: SessionOutcome;
  taskId?: string;
  /** Snapshot of the task title, so the log still reads well after the task is deleted. */
  taskTitle?: string;
  tagIds?: string[];
  rating?: SessionRating;
  note?: string;
  /** True when the session was logged after the fact (not recorded by the timer). */
  manual?: boolean;
}

/** Fixed, accessible tag palette. Each id maps to the CSS variable `--tag-<id>`. */
export type TagColor = 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'purple' | 'pink';

export interface Tag {
  id: string;
  name: string;
  color: TagColor;
}
