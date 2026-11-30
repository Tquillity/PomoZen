import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { useInsightSources } from '../../hooks/useInsights';
import { tagColorVar, useTagStore } from '../../store/useTagStore';
import { cn } from '../../utils/cn';
import {
  formatDuration,
  formatHour,
  getAverageFocusSessionSec,
  getBestHours,
  getEstimateAccuracy,
  getFocusByHour,
  getHeatmap,
  getTimeByTag,
  getWeeklyReview,
} from '../../utils/sessionInsights';
import type { HeatmapCell } from '../../utils/sessionInsights';

const CELL = 10;
const GAP = 2;
const WEEKDAY_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', ''];
const LEVEL_FILL = [
  'var(--chart-level-0)',
  'var(--chart-level-1)',
  'var(--chart-level-2)',
  'var(--chart-level-3)',
  'var(--chart-level-4)',
];

type TagRange = '30d' | 'all';

const segmentClass = (active: boolean) =>
  cn(
    'px-3 py-1 text-xs font-medium rounded transition-colors',
    active ? 'bg-white text-black' : 'text-white/70 hover:text-white'
  );

const Heatmap = ({ cells }: { cells: HeatmapCell[] }) => {
  const weeks = cells.length / 7;
  const past = cells.filter((c) => !c.inFuture);
  const activeDays = past.filter((c) => c.focusMin > 0).length;
  const totalMin = past.reduce((sum, c) => sum + c.focusMin, 0);
  const busiest = past.reduce<HeatmapCell | null>((best, c) => (c.focusMin > (best?.focusMin ?? 0) ? c : best), null);
  const labelWidth = 26;
  const width = labelWidth + weeks * (CELL + GAP);
  const height = 14 + 7 * (CELL + GAP);

  const monthLabels: Array<{ week: number; label: string }> = [];
  for (let w = 0; w < weeks; w += 1) {
    const month = cells[w * 7].date.slice(0, 7);
    const previous = w === 0 ? null : cells[(w - 1) * 7].date.slice(0, 7);
    if (month !== previous && w < weeks - 2) {
      monthLabels.push({ week: w, label: format(parseISO(cells[w * 7].date), 'MMM') });
    }
  }

  const months = new Map<string, number>();
  past.forEach((c) => months.set(c.date.slice(0, 7), (months.get(c.date.slice(0, 7)) ?? 0) + c.focusMin));

  const summary =
    `Focus heatmap for the last ${weeks} weeks: ${formatDuration(totalMin * 60)} on ${activeDays} active days.` +
    (busiest ? ` Busiest day ${format(parseISO(busiest.date), 'MMM d, yyyy')} with ${busiest.focusMin} minutes.` : '');

  return (
    <div className="flex flex-col gap-2">
      <div
        className="overflow-x-auto custom-scrollbar rounded-xl"
        tabIndex={0}
        role="region"
        aria-label="Focus heatmap, scrollable"
      >
        <svg width={width} height={height} role="img" aria-label={summary} className="block">
          {monthLabels.map((m) => (
            <text
              key={m.week}
              x={labelWidth + m.week * (CELL + GAP)}
              y={9}
              className="fill-current text-white/70"
              fontSize={9}
            >
              {m.label}
            </text>
          ))}
          {WEEKDAY_LABELS.map((label, i) =>
            label ? (
              <text key={label} x={0} y={14 + i * (CELL + GAP) + CELL - 1} className="fill-current text-white/70" fontSize={9}>
                {label}
              </text>
            ) : null
          )}
          {cells.map((c) =>
            c.inFuture ? null : (
              <rect
                key={c.date}
                x={labelWidth + c.week * (CELL + GAP)}
                y={14 + c.weekday * (CELL + GAP)}
                width={CELL}
                height={CELL}
                rx={2}
                style={{ fill: LEVEL_FILL[c.level] }}
              >
                <title>{`${format(parseISO(c.date), 'EEE, MMM d, yyyy')}: ${c.focusMin} focus minutes`}</title>
              </rect>
            )
          )}
        </svg>
      </div>
      <div className="flex items-center justify-end gap-1 text-[10px] text-white/70" aria-hidden="true">
        <span>Less</span>
        {LEVEL_FILL.map((fill) => (
          <span key={fill} className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: fill }} />
        ))}
        <span>More</span>
      </div>
      <details className="text-xs text-white/80">
        <summary className="cursor-pointer select-none">Show heatmap as a table</summary>
        <table className="mt-2 w-full text-left">
          <caption className="sr-only">Focus time per month</caption>
          <thead>
            <tr>
              <th scope="col" className="py-1 font-semibold">Month</th>
              <th scope="col" className="py-1 font-semibold text-right">Focus time</th>
            </tr>
          </thead>
          <tbody>
            {Array.from(months).map(([month, minutes]) => (
              <tr key={month} className="border-t border-(--surface-border-soft)">
                <td className="py-1">{format(parseISO(`${month}-01`), 'MMMM yyyy')}</td>
                <td className="py-1 text-right">{formatDuration(minutes * 60)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
};

const HourChart = ({ byHour }: { byHour: number[] }) => {
  const max = Math.max(1, ...byHour);
  const best = getBestHours(byHour);
  const summary =
    best.length === 0
      ? 'Focus by hour of day: no logged focus sessions yet.'
      : `Focus by hour of day. Best hours: ${best.map((b) => `${formatHour(b.hour)} (${b.minutes} min)`).join(', ')}.`;
  return (
    <div className="flex flex-col gap-2">
      <div role="img" aria-label={summary} className="flex h-24 items-end gap-0.5">
        {byHour.map((minutes, hour) => (
          <div key={hour} className="flex h-full flex-1 flex-col justify-end" title={`${formatHour(hour)}: ${minutes} min`}>
            <div className="w-full rounded-t-sm bg-(--chart-track) h-full flex flex-col justify-end">
              <div
                className="w-full rounded-t-sm bg-(--chart-bar)"
                style={{ height: `${(minutes / max) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-white/70" aria-hidden="true">
        <span>12 AM</span>
        <span>6 AM</span>
        <span>12 PM</span>
        <span>6 PM</span>
        <span>11 PM</span>
      </div>
      <p className="text-xs text-white/80">
        {best.length === 0 ? 'Complete a few focus sessions to see your best hours.' : `Best hours: ${best.map((b) => formatHour(b.hour)).join(', ')}`}
      </p>
      <details className="text-xs text-white/80">
        <summary className="cursor-pointer select-none">Show hours as a table</summary>
        <table className="mt-2 w-full text-left">
          <caption className="sr-only">Focus minutes per hour of day</caption>
          <thead>
            <tr>
              <th scope="col" className="py-1 font-semibold">Hour</th>
              <th scope="col" className="py-1 font-semibold text-right">Focus minutes</th>
            </tr>
          </thead>
          <tbody>
            {byHour.map((minutes, hour) => (
              <tr key={hour} className="border-t border-(--surface-border-soft)">
                <td className="py-1">{formatHour(hour)}</td>
                <td className="py-1 text-right">{minutes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
};

export const InsightsPanel = () => {
  const { totals, sessions, tasks } = useInsightSources();
  const tags = useTagStore((state) => state.tags);
  const [now] = useState(() => Date.now());
  const [tagRange, setTagRange] = useState<TagRange>('30d');

  const insights = useMemo(
    () => ({
      heatmap: getHeatmap(totals, now),
      byHour: getFocusByHour(sessions),
      averageSec: getAverageFocusSessionSec(sessions),
      accuracy: getEstimateAccuracy(tasks, sessions),
      weekly: getWeeklyReview(totals, sessions, now),
    }),
    [totals, sessions, tasks, now]
  );
  const byTag = useMemo(
    () => getTimeByTag(sessions, tagRange === '30d' ? now - 30 * 24 * 3600 * 1000 : 0),
    [sessions, tagRange, now]
  );
  const tagName = (id: string | null) =>
    id === null ? 'Untagged' : tags.find((t) => t.id === id)?.name ?? 'Deleted tag';
  const tagColor = (id: string | null) => {
    const tag = id === null ? undefined : tags.find((t) => t.id === id);
    return tag ? tagColorVar(tag.color) : 'var(--chart-bar-muted)';
  };
  const maxTagSec = Math.max(1, ...byTag.map((t) => t.seconds));
  const { weekly, accuracy } = insights;

  return (
    <div className="app-modal-stack">
      {/* Weekly review */}
      <section className="app-modal-section" aria-labelledby="weekly-review-title">
        <h3 id="weekly-review-title" className="app-modal-section-title">Weekly Review</h3>
        <div className="app-subsurface rounded-[24px] p-4 flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            <div className="app-metric-card">
              <div className="app-metric-value truncate">{formatDuration(weekly.thisWeekSec)}</div>
              <div className="app-metric-label">This week</div>
            </div>
            <div className="app-metric-card">
              <div className="app-metric-value truncate">{formatDuration(weekly.lastWeekSec)}</div>
              <div className="app-metric-label">Last week</div>
            </div>
            <div className="app-metric-card">
              <div className="app-metric-value truncate">
                {weekly.changePct === null ? '--' : `${weekly.changePct > 0 ? '+' : ''}${weekly.changePct}%`}
              </div>
              <div className="app-metric-label">Change</div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <div>
              <p className="app-eyebrow mb-1">Top tasks</p>
              {weekly.topTasks.length === 0 ? (
                <p className="text-white/70 text-xs">No task time logged this week.</p>
              ) : (
                <ol className="space-y-1">
                  {weekly.topTasks.map((t) => (
                    <li key={t.taskId} className="flex justify-between gap-2">
                      <span className="truncate">{t.title}</span>
                      <span className="shrink-0 text-white/80">{formatDuration(t.seconds)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            <div>
              <p className="app-eyebrow mb-1">Top tags</p>
              {weekly.topTags.length === 0 ? (
                <p className="text-white/70 text-xs">No tagged time this week.</p>
              ) : (
                <ol className="space-y-1">
                  {weekly.topTags.map((t) => (
                    <li key={t.tagId ?? 'none'} className="flex justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: tagColor(t.tagId) }} />
                        <span className="truncate">{tagName(t.tagId)}</span>
                      </span>
                      <span className="shrink-0 text-white/80">{formatDuration(t.seconds)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Year heatmap */}
      <section className="app-modal-section" aria-labelledby="heatmap-title">
        <h3 id="heatmap-title" className="app-modal-section-title">Focus Calendar</h3>
        <div className="app-subsurface rounded-[24px] p-4">
          <Heatmap cells={insights.heatmap} />
        </div>
      </section>

      {/* Habits */}
      <section className="app-modal-section" aria-labelledby="habits-title">
        <h3 id="habits-title" className="app-modal-section-title">Focus Habits</h3>
        <div className="grid grid-cols-2 gap-2">
          <div className="app-metric-card">
            <div className="app-metric-value truncate">
              {insights.averageSec === null ? '--' : formatDuration(insights.averageSec)}
            </div>
            <div className="app-metric-label">Avg focus session</div>
          </div>
          <div className="app-metric-card">
            <div className="app-metric-value truncate">{accuracy.overall === null ? '--' : `${accuracy.overall}%`}</div>
            <div className="app-metric-label">Estimate accuracy</div>
          </div>
        </div>
        <div className="app-subsurface rounded-[24px] p-4">
          <p className="app-eyebrow mb-2">Best hours of day</p>
          <HourChart byHour={insights.byHour} />
        </div>
      </section>

      {/* Estimate accuracy over time */}
      <section className="app-modal-section" aria-labelledby="accuracy-title">
        <h3 id="accuracy-title" className="app-modal-section-title">Estimates vs Actual</h3>
        <div className="app-subsurface rounded-[24px] p-4 text-xs text-white/80">
          {accuracy.points.length === 0 ? (
            <p>Complete tasks with an estimate to see how accurate your plans are.</p>
          ) : (
            <table className="w-full text-left">
              <caption className="sr-only">
                Estimated versus actual pomodoros on completed tasks, by month of the last session
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="py-1 font-semibold">Month</th>
                  <th scope="col" className="py-1 font-semibold text-right">Tasks</th>
                  <th scope="col" className="py-1 font-semibold text-right">Est.</th>
                  <th scope="col" className="py-1 font-semibold text-right">Actual</th>
                  <th scope="col" className="py-1 font-semibold w-1/3">Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {accuracy.points.map((p) => (
                  <tr key={p.month} className="border-t border-(--surface-border-soft)">
                    <td className="py-1">{p.month === 'undated' ? 'Undated' : format(parseISO(`${p.month}-01`), 'MMM yyyy')}</td>
                    <td className="py-1 text-right">{p.tasks}</td>
                    <td className="py-1 text-right">{p.estimated}</td>
                    <td className="py-1 text-right">{p.actual}</td>
                    <td className="py-1 pl-2">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 rounded-full bg-(--chart-track)" aria-hidden="true">
                          <div className="h-full rounded-full bg-(--chart-bar)" style={{ width: `${p.accuracy ?? 0}%` }} />
                        </div>
                        <span className="w-9 text-right">{p.accuracy === null ? '--' : `${p.accuracy}%`}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Time by tag */}
      <section className="app-modal-section" aria-labelledby="tags-time-title">
        <div className="flex items-center justify-between gap-2">
          <h3 id="tags-time-title" className="app-modal-section-title">Time by Tag</h3>
          <div className="app-segmented flex" role="group" aria-label="Time by tag range">
            <button type="button" className={segmentClass(tagRange === '30d')} aria-pressed={tagRange === '30d'} onClick={() => setTagRange('30d')}>
              30 days
            </button>
            <button type="button" className={segmentClass(tagRange === 'all')} aria-pressed={tagRange === 'all'} onClick={() => setTagRange('all')}>
              All time
            </button>
          </div>
        </div>
        <div className="app-subsurface rounded-[24px] p-4 text-sm">
          {byTag.length === 0 ? (
            <p className="text-xs text-white/70">No logged focus time in this range. Add tags to tasks in Settings, then pick them on a task.</p>
          ) : (
            <ul className="space-y-2">
              {byTag.map((t) => (
                <li key={t.tagId ?? 'untagged'}>
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: tagColor(t.tagId) }} />
                      <span className="truncate">{tagName(t.tagId)}</span>
                    </span>
                    <span className="shrink-0 text-white/80">{formatDuration(t.seconds)}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-(--chart-track)" aria-hidden="true">
                    <div className="h-full rounded-full" style={{ width: `${(t.seconds / maxTagSec) * 100}%`, background: tagColor(t.tagId) }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-white/70">A session with several tags counts toward each of them.</p>
        </div>
      </section>
    </div>
  );
};
