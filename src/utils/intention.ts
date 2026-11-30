import { isFocusMode } from '../types';
import type { TimerMode } from '../types';

export interface TimerSnapshot {
  mode: TimerMode;
  isRunning: boolean;
  timeLeft: number;
  /** Flow: elapsed seconds while paused (0 once the session is stopped). */
  countUpSeconds?: number;
  /** Flow: break proposed after a counted Flow session was stopped. */
  flowBreakProposal?: number | null;
}

export type IntentionAction = 'commit' | 'clear' | 'reset' | null;

/**
 * What should happen to the session intention after a timer state change.
 * Applies to both focus modes (pomodoro and Flow).
 * - `commit`: a focus session started fresh (no intention yet, or the mode
 *   just changed into a running focus session).
 * - `clear`: the mode changed (session completed, skipped or switched), or a
 *   Flow session was stopped and recorded.
 * - `reset`: the focus session was reset to its full length (pomodoro), or a
 *   Flow session was stopped before anything was recorded; the intention is
 *   offered again as the draft.
 *
 * Flow never changes mode when it ends: stopping it sets `countUpSeconds` to
 * 0 while not running (pausing keeps the elapsed seconds), and a recorded
 * Flow session proposes a break.
 */
export const getIntentionAction = (
  prev: TimerSnapshot,
  next: TimerSnapshot,
  hasIntention: boolean,
  fullDuration: number
): IntentionAction => {
  if (prev.mode !== next.mode) {
    // Auto-started focus session: the old intention is replaced right away.
    return isFocusMode(next.mode) && next.isRunning ? 'commit' : 'clear';
  }
  if (!isFocusMode(next.mode)) return null;
  if (!prev.isRunning && next.isRunning && !hasIntention) return 'commit';

  if (next.mode === 'flow') {
    const wasActive = prev.isRunning || (prev.countUpSeconds ?? 0) > 0;
    const stopped = !next.isRunning && (next.countUpSeconds ?? 0) === 0;
    if (!hasIntention || !wasActive || !stopped) return null;
    return next.flowBreakProposal != null ? 'clear' : 'reset';
  }

  if (
    hasIntention &&
    !next.isRunning &&
    next.timeLeft >= fullDuration &&
    prev.timeLeft < fullDuration
  ) {
    return 'reset';
  }
  return null;
};
