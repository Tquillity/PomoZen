import type { TimerMode } from '../types';

export interface TimerSnapshot {
  mode: TimerMode;
  isRunning: boolean;
  timeLeft: number;
}

export type IntentionAction = 'commit' | 'clear' | 'reset' | null;

/**
 * What should happen to the session intention after a timer state change.
 * - `commit`: a focus session started fresh (no intention yet, or the mode
 *   just changed into a running focus session).
 * - `clear`: the mode changed (session completed, skipped or switched).
 * - `reset`: the focus session was reset to its full length; the intention is
 *   offered again as the draft.
 */
export const getIntentionAction = (
  prev: TimerSnapshot,
  next: TimerSnapshot,
  hasIntention: boolean,
  fullDuration: number
): IntentionAction => {
  if (prev.mode !== next.mode) {
    // Auto-started focus session: the old intention is replaced right away.
    return next.mode === 'pomodoro' && next.isRunning ? 'commit' : 'clear';
  }
  if (next.mode !== 'pomodoro') return null;
  if (!prev.isRunning && next.isRunning && !hasIntention) return 'commit';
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
