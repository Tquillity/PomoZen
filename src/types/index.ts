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
  /** Day (`YYYY-MM-DD`) the task is planned for. Missing on legacy data = today. */
  plannedFor?: string;
  /** True when the task was unfinished on an earlier day and moved to today. */
  carriedOver?: boolean;
  /** Completed on an earlier day: hidden from the planner, kept for insights. */
  archived?: boolean;
}

