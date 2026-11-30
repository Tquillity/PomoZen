import { describe, it, expect } from 'vitest';
import {
  formatDuration,
  getAverageFocusSessionSec,
  getBestHours,
  getDailyTotals,
  getEstimateAccuracy,
  getFocusByHour,
  getHeatmap,
  getTimeByTag,
  getWeeklyReview,
  sumTotals,
  toLocalTimestamp,
} from '../utils/sessionInsights';
import type { SessionRecord, Task } from '../types';

const DUR = { pomodoro: 25, short: 5, long: 15 };
const at = (date: string, time = '10:00') => toLocalTimestamp(date, time)!;
const session = (start: number, durationSec: number, overrides: Partial<SessionRecord> = {}): SessionRecord => ({
  id: `${start}-${durationSec}-${Math.random()}`,
  start,
  end: start + durationSec * 1000,
  mode: 'pomodoro',
  durationSec,
  outcome: 'completed',
  ...overrides,
});

describe('getDailyTotals', () => {
  it('estimates days without sessions from counts x durations', () => {
    const totals = getDailyTotals({ '2026-01-05': { pomodoro: 2, short: 1, long: 1 } }, [], DUR);
    expect(totals['2026-01-05']).toEqual({ focusSec: 3000, breakSec: 1200, focusCount: 2, breakCount: 2, estimated: true });
  });

  it('uses real seconds where sessions exist and only estimates unmatched counts', () => {
    const sessions = [
      session(at('2026-01-05', '09:00'), 1200),
      session(at('2026-01-05', '11:00'), 600, { outcome: 'abandoned' }),
    ];
    // history: 2 completed focus sessions; only one is in the log -> one estimated.
    const totals = getDailyTotals({ '2026-01-05': { pomodoro: 2, short: 0, long: 0 } }, sessions, DUR);
    expect(totals['2026-01-05'].focusSec).toBe(1200 + 600 + 1500);
    expect(totals['2026-01-05'].focusCount).toBe(2);
    expect(totals['2026-01-05'].estimated).toBe(true);
  });

  it('is exact when every completion is logged and counts manual sessions', () => {
    const sessions = [
      session(at('2026-01-05'), 1400),
      session(at('2026-01-05', '15:00'), 900, { manual: true }),
    ];
    const totals = getDailyTotals({ '2026-01-05': { pomodoro: 1, short: 0, long: 0 } }, sessions, DUR);
    expect(totals['2026-01-05']).toMatchObject({ focusSec: 2300, focusCount: 2, estimated: false });
    expect(sumTotals(totals).focusSec).toBe(2300);
  });
});

describe('heatmap', () => {
  it('builds 53 Monday-first weeks ending this week with quartile levels', () => {
    const now = at('2026-11-30', '12:00'); // a Monday
    const totals = getDailyTotals({}, [session(at('2026-11-30', '08:00'), 3600), session(at('2026-11-23', '08:00'), 900)], DUR);
    const cells = getHeatmap(totals, now);
    expect(cells).toHaveLength(53 * 7);
    const today = cells.find((c) => c.date === '2026-11-30')!;
    expect(today).toMatchObject({ focusMin: 60, level: 4, weekday: 0, week: 52 });
    expect(cells.find((c) => c.date === '2026-11-23')!.level).toBe(1);
    expect(cells.find((c) => c.date === '2026-12-01')!.inFuture).toBe(true);
    expect(cells.find((c) => c.date === '2026-11-01')!.level).toBe(0);
  });
});

describe('best hours and averages', () => {
  it('spreads time over the hours a session spans', () => {
    const byHour = getFocusByHour([session(at('2026-01-05', '09:30'), 3600)]);
    expect(byHour[9]).toBe(30);
    expect(byHour[10]).toBe(30);
    expect(getBestHours(byHour)).toEqual([{ hour: 9, minutes: 30 }, { hour: 10, minutes: 30 }]);
  });

  it('ignores breaks and averages completed focus sessions', () => {
    const sessions = [
      session(at('2026-01-05'), 1500),
      session(at('2026-01-05', '11:00'), 900),
      session(at('2026-01-05', '12:00'), 300, { outcome: 'abandoned' }),
      session(at('2026-01-05', '13:00'), 300, { mode: 'short' }),
    ];
    expect(getAverageFocusSessionSec(sessions)).toBe(1200);
    expect(getFocusByHour(sessions)[13]).toBe(0);
    expect(getAverageFocusSessionSec([])).toBeNull();
  });
});

describe('estimate accuracy', () => {
  it('groups completed tasks by month of their last session', () => {
    const tasks: Task[] = [
      { id: 'a', title: 'A', completed: true, estPomodoros: 2, actPomodoros: 4 },
      { id: 'b', title: 'B', completed: true, estPomodoros: 3, actPomodoros: 3 },
      { id: 'c', title: 'C', completed: false, estPomodoros: 3, actPomodoros: 1 },
    ];
    const sessions = [session(at('2026-01-05'), 1500, { taskId: 'a' }), session(at('2026-02-05'), 1500, { taskId: 'a' })];
    const result = getEstimateAccuracy(tasks, sessions);
    expect(result.tasks).toBe(2);
    expect(result.overall).toBe(Math.round((5 / 7) * 100));
    expect(result.points).toEqual([
      { month: 'undated', estimated: 3, actual: 3, tasks: 1, accuracy: 100 },
      { month: '2026-02', estimated: 2, actual: 4, tasks: 1, accuracy: 50 },
    ]);
  });
});

describe('tags and weekly review', () => {
  const now = at('2026-11-26', '18:00'); // Thursday
  const sessions = [
    session(at('2026-11-24'), 1500, { taskId: 't1', taskTitle: 'Report', tagIds: ['work'] }),
    session(at('2026-11-25'), 1500, { taskId: 't1', taskTitle: 'Report', tagIds: ['work', 'writing'] }),
    session(at('2026-11-25', '14:00'), 600, { taskId: 't2', taskTitle: 'Email' }),
    session(at('2026-11-18'), 1500, { tagIds: ['work'] }),
    session(at('2026-11-25', '15:00'), 300, { mode: 'short', tagIds: ['work'] }),
  ];

  it('sums focus time per tag, counting multi-tag sessions for each tag', () => {
    expect(getTimeByTag(sessions)).toEqual([
      { tagId: 'work', seconds: 4500 },
      { tagId: 'writing', seconds: 1500 },
      { tagId: null, seconds: 600 },
    ]);
    expect(getTimeByTag(sessions, at('2026-11-23', '00:00'))[0]).toEqual({ tagId: 'work', seconds: 3000 });
  });

  it('compares this week with last week and lists top tasks and tags', () => {
    const totals = getDailyTotals({}, sessions, DUR);
    const review = getWeeklyReview(totals, sessions, now);
    expect(review.weekStart).toBe('2026-11-23');
    expect(review.thisWeekSec).toBe(3600);
    expect(review.lastWeekSec).toBe(1500);
    expect(review.changePct).toBe(140);
    expect(review.topTasks.map((t) => [t.title, t.seconds])).toEqual([['Report', 3000], ['Email', 600]]);
    expect(review.topTags.map((t) => t.tagId)).toEqual(['work', 'writing']);
  });

  it('reports no change percentage without last-week data', () => {
    expect(getWeeklyReview({}, [], now).changePct).toBeNull();
  });
});

describe('formatting helpers', () => {
  it('formats durations and parses local timestamps', () => {
    expect(formatDuration(5400)).toBe('1h 30m');
    expect(formatDuration(1500)).toBe('25m');
    expect(toLocalTimestamp('2026-02-30', '10:00')).toBeNull();
    expect(toLocalTimestamp('2026-02-03', '25:00')).toBeNull();
    expect(new Date(toLocalTimestamp('2026-02-03', '07:05')!).getHours()).toBe(7);
  });
});
