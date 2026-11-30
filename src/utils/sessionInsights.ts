/**
 * @fileoverview Pure calculations behind the stats modal.
 *
 * Time is measured from the session log (real, pause-excluded seconds).
 * Days logged before the session log existed only have daily counts in the
 * time store's `history`; for those (and for any count not matched by a
 * logged session) time is estimated as `count x the current duration`.
 *
 * A session belongs to the calendar day on which it ended, matching how
 * `history` counts completions. "Best hours" spreads a session's time over
 * the clock hours it spanned.
 *
 * @module sessionInsights
 */

import { addDays, format, startOfWeek, subDays, subWeeks } from 'date-fns';
import type { HistoryByDate, SessionRecord, Task, TimedMode } from '../types';
import { isFocusMode } from '../types';
import { flowCountsAsPomodoro } from './focusModes';

export interface DayTotals {
  focusSec: number;
  breakSec: number;
  focusCount: number;
  breakCount: number;
  /** True when part of the day's time is estimated from counts (no session data). */
  estimated: boolean;
}

export type DailyTotals = Record<string, DayTotals>;

const MODES: TimedMode[] = ['pomodoro', 'short', 'long'];

export const dayKeyOf = (ms: number) => format(new Date(ms), 'yyyy-MM-dd');

const emptyDay = (): DayTotals => ({ focusSec: 0, breakSec: 0, focusCount: 0, breakCount: 0, estimated: false });

/**
 * Per-day focus/break seconds and completed-session counts.
 *
 * For each day and mode:
 * - seconds = sum of logged session seconds (any outcome, incl. manual)
 *             + max(0, history count - timer-logged completions) x duration
 * - count   = history count + manually logged completed sessions
 *
 * Flow sessions are focus time: their seconds go to the pomodoro bucket, and
 * a completed Flow session of at least one pomodoro duration matches the
 * pomodoro the timer added to `history` (see utils/focusModes.ts).
 */
export const getDailyTotals = (
  history: HistoryByDate,
  sessions: SessionRecord[],
  durationsMin: Record<TimedMode, number>
): DailyTotals => {
  const seconds: Record<string, Record<TimedMode, number>> = {};
  const loggedCompletions: Record<string, Record<TimedMode, number>> = {};
  const manualCompletions: Record<string, Record<TimedMode, number>> = {};
  const zero = () => ({ pomodoro: 0, short: 0, long: 0 });

  for (const s of sessions) {
    const key = dayKeyOf(s.end);
    const mode: TimedMode = s.mode === 'flow' ? 'pomodoro' : s.mode;
    (seconds[key] ??= zero())[mode] += s.durationSec;
    const countsAsCompletion =
      s.mode !== 'flow' || flowCountsAsPomodoro(s.durationSec, durationsMin.pomodoro * 60);
    if (s.outcome === 'completed' && countsAsCompletion) {
      const bucket = s.manual ? (manualCompletions[key] ??= zero()) : (loggedCompletions[key] ??= zero());
      bucket[mode] += 1;
    }
  }

  const keys = new Set([...Object.keys(history), ...Object.keys(seconds)]);
  const totals: DailyTotals = {};
  for (const key of keys) {
    const day = emptyDay();
    for (const mode of MODES) {
      const counted = history[key]?.[mode] ?? 0;
      const uncovered = Math.max(0, counted - (loggedCompletions[key]?.[mode] ?? 0));
      const sec = (seconds[key]?.[mode] ?? 0) + uncovered * durationsMin[mode] * 60;
      const count = counted + (manualCompletions[key]?.[mode] ?? 0);
      if (uncovered > 0) day.estimated = true;
      if (mode === 'pomodoro') {
        day.focusSec += sec;
        day.focusCount += count;
      } else {
        day.breakSec += sec;
        day.breakCount += count;
      }
    }
    totals[key] = day;
  }
  return totals;
};

export const sumTotals = (totals: DailyTotals, keys?: string[]) => {
  const list = keys ? keys.map((k) => totals[k]).filter(Boolean) : Object.values(totals);
  return list.reduce(
    (acc, d) => ({
      focusSec: acc.focusSec + d.focusSec,
      breakSec: acc.breakSec + d.breakSec,
      focusCount: acc.focusCount + d.focusCount,
      breakCount: acc.breakCount + d.breakCount,
    }),
    { focusSec: 0, breakSec: 0, focusCount: 0, breakCount: 0 }
  );
};

export interface HeatmapCell {
  date: string;
  focusMin: number;
  /** 0 = none, 1-4 = quartiles of the busiest day in range. */
  level: 0 | 1 | 2 | 3 | 4;
  week: number;
  /** 0 = Monday ... 6 = Sunday. */
  weekday: number;
  inFuture: boolean;
}

/** GitHub-style grid: `weeks` columns ending with the week containing `now`. */
export const getHeatmap = (totals: DailyTotals, now: number = Date.now(), weeks = 53): HeatmapCell[] => {
  const today = dayKeyOf(now);
  const firstMonday = subWeeks(startOfWeek(new Date(now), { weekStartsOn: 1 }), weeks - 1);
  const raw: Array<Omit<HeatmapCell, 'level'>> = [];
  for (let i = 0; i < weeks * 7; i += 1) {
    const date = format(addDays(firstMonday, i), 'yyyy-MM-dd');
    raw.push({
      date,
      focusMin: Math.round((totals[date]?.focusSec ?? 0) / 60),
      week: Math.floor(i / 7),
      weekday: i % 7,
      inFuture: date > today,
    });
  }
  const max = Math.max(0, ...raw.map((c) => c.focusMin));
  return raw.map((c) => ({
    ...c,
    level: c.focusMin <= 0 || max === 0 ? 0 : (Math.min(4, Math.ceil((c.focusMin / max) * 4)) as 1 | 2 | 3 | 4),
  }));
};

/** Focus minutes by clock hour (0-23), from logged focus sessions. */
export const getFocusByHour = (sessions: SessionRecord[]): number[] => {
  const secs = new Array<number>(24).fill(0);
  for (const s of sessions) {
    if (!isFocusMode(s.mode) || s.durationSec <= 0) continue;
    const span = Math.max(1, s.end - s.start);
    const scale = (s.durationSec * 1000) / span;
    let cursor = s.start;
    while (cursor < s.end) {
      const d = new Date(cursor);
      const nextHour = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
      const sliceEnd = Math.min(nextHour, s.end);
      secs[d.getHours()] += ((sliceEnd - cursor) * scale) / 1000;
      cursor = sliceEnd;
    }
    if (s.end <= s.start) secs[new Date(s.start).getHours()] += s.durationSec;
  }
  return secs.map((v) => Math.round(v / 60));
};

/** Top hours by focus minutes, best first (hours with no focus are left out). */
export const getBestHours = (byHour: number[], count = 3) =>
  byHour
    .map((minutes, hour) => ({ hour, minutes }))
    .filter((h) => h.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes || a.hour - b.hour)
    .slice(0, count);

/** Average length of completed focus sessions in seconds, or null without data. */
export const getAverageFocusSessionSec = (sessions: SessionRecord[]) => {
  const focus = sessions.filter((s) => isFocusMode(s.mode) && s.outcome === 'completed');
  if (focus.length === 0) return null;
  return Math.round(focus.reduce((sum, s) => sum + s.durationSec, 0) / focus.length);
};

export interface AccuracyPoint {
  month: string;
  estimated: number;
  actual: number;
  tasks: number;
  /** min/max ratio in percent (100 = perfect). */
  accuracy: number | null;
}

const accuracyOf = (est: number, act: number) =>
  est === 0 || act === 0 ? null : Math.round((Math.min(est, act) / Math.max(est, act)) * 100);

/**
 * Estimate vs actual pomodoros on completed tasks, grouped by the month of
 * each task's last logged session (tasks have no completion date). Completed
 * tasks without any logged session are grouped under `undated`.
 */
export const getEstimateAccuracy = (tasks: Task[], sessions: SessionRecord[]) => {
  const lastSession: Record<string, number> = {};
  for (const s of sessions) {
    if (s.taskId && (lastSession[s.taskId] ?? 0) < s.end) lastSession[s.taskId] = s.end;
  }
  const byMonth: Record<string, AccuracyPoint> = {};
  let est = 0;
  let act = 0;
  const done = tasks.filter((t) => t.completed && t.actPomodoros > 0);
  for (const t of done) {
    const month = lastSession[t.id] ? format(new Date(lastSession[t.id]), 'yyyy-MM') : 'undated';
    const point = (byMonth[month] ??= { month, estimated: 0, actual: 0, tasks: 0, accuracy: null });
    point.estimated += t.estPomodoros;
    point.actual += t.actPomodoros;
    point.tasks += 1;
    est += t.estPomodoros;
    act += t.actPomodoros;
  }
  const points = Object.values(byMonth)
    .map((p) => ({ ...p, accuracy: accuracyOf(p.estimated, p.actual) }))
    .sort((a, b) => (a.month === 'undated' ? -1 : b.month === 'undated' ? 1 : a.month.localeCompare(b.month)));
  return { overall: accuracyOf(est, act), estimated: est, actual: act, tasks: done.length, points };
};

export interface TagTime {
  /** null = untagged. */
  tagId: string | null;
  seconds: number;
}

/**
 * Focus seconds per tag since `sinceMs`. A session with several tags counts
 * in full for each of them, so the sum can exceed total focus time.
 */
export const getTimeByTag = (sessions: SessionRecord[], sinceMs = 0): TagTime[] => {
  const map = new Map<string | null, number>();
  for (const s of sessions) {
    if (!isFocusMode(s.mode) || s.end < sinceMs) continue;
    const ids = s.tagIds && s.tagIds.length > 0 ? s.tagIds : [null];
    for (const id of ids) map.set(id, (map.get(id) ?? 0) + s.durationSec);
  }
  return Array.from(map, ([tagId, seconds]) => ({ tagId, seconds })).sort((a, b) => b.seconds - a.seconds);
};

export interface WeeklyReview {
  weekStart: string;
  thisWeekSec: number;
  lastWeekSec: number;
  /** Percent change vs last week; null when last week had no focus time. */
  changePct: number | null;
  thisWeekSessions: number;
  topTasks: Array<{ taskId: string; title: string; seconds: number }>;
  topTags: TagTime[];
}

/** This week (Monday start) vs last week, with top tasks and tags this week. */
export const getWeeklyReview = (
  totals: DailyTotals,
  sessions: SessionRecord[],
  now: number = Date.now(),
  top = 3
): WeeklyReview => {
  const weekStart = startOfWeek(new Date(now), { weekStartsOn: 1 });
  const daysOf = (start: Date) => Array.from({ length: 7 }, (_, i) => format(addDays(start, i), 'yyyy-MM-dd'));
  const thisWeek = sumTotals(totals, daysOf(weekStart));
  const lastWeek = sumTotals(totals, daysOf(subDays(weekStart, 7)));
  const since = weekStart.getTime();

  const taskMap = new Map<string, { title: string; seconds: number }>();
  for (const s of sessions) {
    if (!isFocusMode(s.mode) || s.end < since || !s.taskId) continue;
    const entry = taskMap.get(s.taskId) ?? { title: s.taskTitle ?? 'Untitled task', seconds: 0 };
    entry.seconds += s.durationSec;
    taskMap.set(s.taskId, entry);
  }

  return {
    weekStart: format(weekStart, 'yyyy-MM-dd'),
    thisWeekSec: thisWeek.focusSec,
    lastWeekSec: lastWeek.focusSec,
    changePct:
      lastWeek.focusSec > 0 ? Math.round(((thisWeek.focusSec - lastWeek.focusSec) / lastWeek.focusSec) * 100) : null,
    thisWeekSessions: thisWeek.focusCount,
    topTasks: Array.from(taskMap, ([taskId, v]) => ({ taskId, ...v }))
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, top),
    topTags: getTimeByTag(sessions, since).filter((t) => t.tagId !== null).slice(0, top),
  };
};

/** "1h 25m", "25m", "0m". */
export const formatDuration = (seconds: number) => {
  const totalMin = Math.round(seconds / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

/** "9 AM", "12 PM". */
export const formatHour = (hour: number) => {
  const suffix = hour < 12 ? 'AM' : 'PM';
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h} ${suffix}`;
};

/** Local `YYYY-MM-DD` + `HH:mm` to a timestamp, or null when invalid. */
export const toLocalTimestamp = (date: string, time: string): number | null => {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const value = new Date(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
  if (value.getMonth() !== +d[2] - 1 || +t[1] > 23 || +t[2] > 59) return null;
  return value.getTime();
};
