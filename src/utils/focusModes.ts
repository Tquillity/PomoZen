/**
 * @fileoverview Pure rules for Flow mode, overflow and count-up display.
 *
 * Kept free of store imports so persistSchemas, stores and components can all
 * use it without circular imports.
 *
 * @module focusModes
 */

/** Default Flow colour: 7.5:1 contrast against white text (WCAG AA). */
export const DEFAULT_FLOW_COLOR = '#5b4a8a';

export const FLOW_BREAK_MIN_MINUTES = 2;
export const FLOW_BREAK_MAX_MINUTES = 30;

/**
 * Break proposed after a Flow session: one fifth of the time worked,
 * rounded to whole minutes and clamped to 2..30 minutes.
 */
export const getFlowBreakMinutes = (focusedSeconds: number): number => {
  const minutes = Math.round(Math.max(0, focusedSeconds) / 60 / 5);
  return Math.min(FLOW_BREAK_MAX_MINUTES, Math.max(FLOW_BREAK_MIN_MINUTES, minutes));
};

/**
 * Stats rule for Flow: a Flow session counts as exactly one completed
 * pomodoro (history, cycle position, daily goal, active task) when it lasted
 * at least one pomodoro duration. Shorter Flow sessions are not counted as a
 * pomodoro; their focused seconds are still reported via `timer:flowComplete`.
 */
export const flowCountsAsPomodoro = (focusedSeconds: number, pomodoroSeconds: number): boolean =>
  pomodoroSeconds > 0 && focusedSeconds >= pomodoroSeconds;

/** Whole seconds elapsed since `startedAt` (never negative). */
export const secondsSince = (startedAt: number, now: number): number =>
  Math.max(0, Math.floor((now - startedAt) / 1000));

const pad = (value: number) => value.toString().padStart(2, '0');

/** `MM:SS`, or `H:MM:SS` from one hour on. */
export const formatCountUp = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

/** Overflow display, e.g. `+03:12`. */
export const formatOverflow = (seconds: number): string => `+${formatCountUp(seconds)}`;

const unit = (count: number, singular: string) =>
  `${count} ${singular}${count === 1 ? '' : 's'}`;

/** Spoken duration, e.g. `3 minutes 12 seconds`. */
export const describeDuration = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(unit(h, 'hour'));
  if (m > 0) parts.push(unit(m, 'minute'));
  if (s > 0 || parts.length === 0) parts.push(unit(s, 'second'));
  return parts.join(' ');
};

/** Accessible overflow label, e.g. `3 minutes 12 seconds over`. */
export const describeOverflow = (seconds: number): string => `${describeDuration(seconds)} over`;
