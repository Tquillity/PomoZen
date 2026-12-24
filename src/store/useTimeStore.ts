/**
 * @fileoverview Timer state management store using Zustand with persistence.
 * 
 * Manages timer state including time remaining, running status, mode, completion history,
 * and automatic mode switching based on Pomodoro technique rules.
 * 
 * @module useTimeStore
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as Comlink from 'comlink';
import { format } from 'date-fns';
import { getWorker, onWorkerError, terminateWorker } from '../services/worker.service';
import type { TimerWorkerRemote } from '../services/worker.service';
import type { DailyStats, HistoryByDate, TimedMode, TimerMode } from '../types';
import { isFocusMode } from '../types';
import { events } from '../services/event.service';
import { useSettingsStore } from './useSettingsStore';
import { useTaskStore } from './useTaskStore';
import { getDuration } from '../utils/timerDefaults';
import { getPomodorosPerCycle, getScheduledBreakMode } from '../utils/timerSchedule';
import { flowCountsAsPomodoro, getFlowBreakMinutes, secondsSince } from '../utils/focusModes';
import { TimeStoreSchema } from '../utils/persistSchemas';
import { createValidatedJSONStorage, isRecord, validatePersisted } from '../utils/persistence';

export const TIME_STORAGE_KEY = 'pomo-time-storage';

/** How long the worker gets to acknowledge `start()` before it is considered dead. */
export const WORKER_START_TIMEOUT_MS = 3000;

/** Minimum gap between automatic worker recoveries (prevents crash loops). */
const AUTO_RECOVERY_COOLDOWN_MS = 10_000;

/** Overflow stops counting after 2 hours and finishes as if Finish was pressed. */
export const OVERFLOW_CAP_MS = 2 * 60 * 60 * 1000;
/**
 * A Flow session left running (overnight, laptop asleep) stops on its own
 * after this long and logs at most this much, instead of e.g. 16 hours.
 */
export const FLOW_CAP_MS = 4 * 60 * 60 * 1000;

/** Upper bound for sessions completed in one catch-up pass. */
const MAX_CATCH_UP_SESSIONS = 100;

// --- sleep cap ---
/**
 * Length of one full Pomodoro cycle in ms (N pomodoros, N-1 short breaks and
 * a long break). A catch-up that is overdue by more than this means the
 * machine slept or the user was away: only the session that was running is
 * completed, and the timer waits, paused, at the next mode.
 */
export const fullCycleMs = (): number => {
  const perCycle = getPomodorosPerCycle();
  return (
    (perCycle * getDuration('pomodoro') +
      (perCycle - 1) * getDuration('short') +
      getDuration('long')) *
    1000
  );
};
// --- end sleep cap ---

export const WORKER_ERROR_MESSAGE =
  'The timer engine stopped responding. Your session time is kept; press Retry to resume.';

const EMPTY_DAILY_STATS: DailyStats = {
  pomodoro: 0,
  short: 0,
  long: 0,
};

const updateHistoryForCompletion = (
  history: HistoryByDate,
  mode: TimerMode,
  completedAt: number
) => {
  const dayKey = format(new Date(completedAt), 'yyyy-MM-dd');
  const currentStats = history[dayKey] ?? EMPTY_DAILY_STATS;
  // A Flow session that counts is recorded as a pomodoro (see focusModes.ts).
  const key: keyof DailyStats = mode === 'flow' ? 'pomodoro' : mode;

  return {
    ...history,
    [dayKey]: {
      ...currentStats,
      [key]: currentStats[key] + 1,
    },
  };
};

const applyCompletedPomodoroToTask = () => {
  const activeId = useTaskStore.getState().activeTaskId;
  if (activeId) {
    useTaskStore.getState().updateActPomo(activeId);
  }
};

const getNextSessionState = (
  mode: TimerMode,
  pomodorosCompleted: number,
  history: HistoryByDate,
  completedAt: number,
  breakReturnsToFlow = false
) => {
  const updatedHistory = updateHistoryForCompletion(history, mode, completedAt);

  if (mode === 'pomodoro') {
    const nextMode = getScheduledBreakMode(pomodorosCompleted);
    return {
      pomodorosCompleted: pomodorosCompleted + 1,
      mode: nextMode,
      timeLeft: getDuration(nextMode),
      history: updatedHistory,
    };
  }

  // A break proposed after a Flow session leads back into Flow.
  const nextMode: TimerMode = breakReturnsToFlow ? 'flow' : 'pomodoro';
  return {
    pomodorosCompleted,
    mode: nextMode,
    timeLeft: getDuration(nextMode),
    history: updatedHistory,
  };
};

const shouldAutoStartMode = (mode: TimerMode) => {
  const { autoStartBreaks, autoStartPomodoros } = useSettingsStore.getState();
  return isFocusMode(mode) ? autoStartPomodoros : autoStartBreaks;
};

const isOverflowEnabled = () => useSettingsStore.getState().overflowEnabled === true;

/** Whole seconds until `endAt`, never less than 1 while the session is still running. */
const secondsUntil = (endAt: number, now: number) =>
  Math.max(1, Math.ceil((endAt - now) / 1000));

const withTimeout = <T,>(promise: Promise<T>, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const timeoutId = setTimeout(() => reject(new Error('Timer worker did not respond')), ms);
    promise.then(
      (value) => {
        clearTimeout(timeoutId);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timeoutId);
        reject(error);
      }
    );
  });

/** Fire-and-forget worker call that can never throw into the UI. */
const callWorker = (action: (worker: TimerWorkerRemote) => unknown) => {
  try {
    const result = action(getWorker());
    if (result instanceof Promise) {
      result.catch(() => {
        // A dead worker is detected (and surfaced) by the next start.
      });
    }
  } catch {
    // Worker could not be created; the next start surfaces the error.
  }
};

/**
 * Timer state interface.
 *
 * Time model: while running, `sessionEndAt` (wall clock) is the single source
 * of truth and `timeLeft` is derived from it on every tick / sync. While
 * paused, `timeLeft` holds the remaining seconds and `sessionEndAt` is null.
 *
 * @property sessionToken - Incremented whenever a session is started, paused,
 *   reset or replaced. Worker ticks carry the token they were started with, so
 *   a stale tick can never affect a newer session. Not persisted.
 * @property workerError - Non-null when the timer worker is dead and could not
 *   be recovered automatically. Not persisted.
 */
interface TimeState {
  timeLeft: number;
  isRunning: boolean;
  mode: TimerMode;
  pomodorosCompleted: number;
  history: HistoryByDate;
  sessionEndAt: number | null;
  sessionToken: number;
  workerError: string | null;
  /**
   * Count-up (Flow and overflow). While running, the wall-clock anchor is the
   * source of truth and `countUpSeconds` is derived from it; while a Flow
   * session is paused `countUpSeconds` holds the elapsed seconds.
   * `overflowStartedAt` is non-null while a finished pomodoro keeps counting
   * past 00:00 (its stats were already recorded at 00:00).
   */
  overflowStartedAt: number | null;
  flowStartedAt: number | null;
  countUpSeconds: number;
  /** The running/next break was proposed by Flow, so it returns to Flow. */
  breakReturnsToFlow: boolean;
  /** Break (minutes) proposed after stopping a Flow session. Not persisted. */
  flowBreakProposal: number | null;

  /** Finish an overflowing pomodoro and move on to its break. */
  finishOverflow: () => void;
  /** Stop a Flow session, record it and propose a break. */
  /** Stop Flow and log it. `at` (default now) is used when the cap ended it earlier. */
  stopFlow: (at?: number) => void;
  /** Start the break proposed by `stopFlow`. */
  startProposedBreak: () => Promise<void>;
  dismissFlowBreak: () => void;

  startTimer: () => Promise<void>;
  pauseTimer: () => void;
  resetTimer: () => void;
  resetCycle: () => void;
  setMode: (mode: TimerMode) => void;
  switchModeWithSkip: (mode: TimerMode) => void;
  /** Called by the worker. Ignored unless running and (if given) the token matches. */
  tick: (sessionToken?: number) => void;
  /** Reconcile the timer against the system clock (after sleep, focus, reload). */
  syncWithWallClock: (now?: number) => Promise<void>;
  /** Recreate the worker and resume the current session from `sessionEndAt`. */
  retryWorker: () => Promise<void>;
  /**
   * Duration policy: a changed duration applies immediately only when the
   * timer is idle (not running, full duration left) in that mode; otherwise it
   * applies from the next session. A running session is never reset.
   */
  applyDurationChange: (
    previous: Record<TimedMode, number>,
    next: Record<TimedMode, number>
  ) => void;
}

type PersistedTimeState = Pick<
  TimeState,
  'mode' | 'pomodorosCompleted' | 'history' | 'isRunning' | 'sessionEndAt'
> & {
  timeLeft?: number;
  overflowStartedAt?: number | null;
  flowStartedAt?: number | null;
  countUpSeconds?: number;
  breakReturnsToFlow?: boolean;
};

/** Shape written by older app versions. v0/v1 stored history as plain counts. */
type LegacyTimeState = Partial<Omit<PersistedTimeState, 'history'>> & {
  history?: Record<string, number | DailyStats>;
};

/**
 * Migrate persisted timer state from older versions.
 * The result is validated (and salvaged) by `merge` afterwards.
 */
export const migrateTimeState = (
  persistedState: unknown,
  version: number
): PersistedTimeState => {
  const state: LegacyTimeState = isRecord(persistedState)
    ? (persistedState as LegacyTimeState)
    : {};

  let history: Record<string, number | DailyStats> = isRecord(state.history)
    ? state.history
    : {};

  if (version === 0 || version === 1) {
    const converted: HistoryByDate = {};
    Object.entries(history).forEach(([date, count]) => {
      converted[date] =
        typeof count === 'number' ? { pomodoro: count, short: 0, long: 0 } : count;
    });
    history = converted;
  }

  const migrated = { ...state, history } as PersistedTimeState;

  if (version < 3) {
    return { ...migrated, isRunning: false, sessionEndAt: null };
  }

  return migrated;
};

export const useTimeStore = create<TimeState>()(
  persist(
    (set, get) => {
      /**
       * Ask the worker to tick for the current session. Waits for the
       * worker's acknowledgement; on timeout/failure the worker is recreated
       * once, and if that fails too the error state is shown.
       */
      const startWorker = async (allowRecreate = true): Promise<boolean> => {
        const token = get().sessionToken;
        try {
          const ack = getWorker().start(Comlink.proxy(() => get().tick(token)));
          await withTimeout(Promise.resolve(ack), WORKER_START_TIMEOUT_MS);
          if (get().workerError !== null) {
            set({ workerError: null });
          }
          return true;
        } catch {
          terminateWorker();
          const stillCurrent = get().isRunning && get().sessionToken === token;
          if (!stillCurrent) return false;
          if (allowRecreate) {
            return startWorker(false);
          }
          set({ workerError: WORKER_ERROR_MESSAGE });
          return false;
        }
      };

      /**
       * Complete every session whose end is at or before `now`.
       * Used by both the live tick and the wall-clock catch-up so history and
       * task counts are applied exactly once. Emits `timer:complete` once, for
       * the most recently completed session, after the state is updated.
       */
      const completeElapsedSessions = (now: number): 'running' | 'stopped' | 'none' => {
        const state = get();
        if (!state.isRunning || state.sessionEndAt === null || state.sessionEndAt > now) {
          return 'none';
        }

        let mode = state.mode;
        let pomodorosCompleted = state.pomodorosCompleted;
        let history = state.history;
        let endAt = state.sessionEndAt;
        let lastCompletedMode: TimerMode = mode;
        let keepRunning = true;
        let iterations = 0;
        let breakReturnsToFlow = state.breakReturnsToFlow;
        // --- count-up hand-off (overflow / Flow) ---
        let countUpKind: 'overflow' | 'flow' | null = null;
        const completedSessions: Array<{ mode: TimerMode; endedAt: number; nextMode: TimerMode }> = [];
        // --- sleep cap: away for more than a full cycle => stop after the first session ---
        const awayTooLong = now - state.sessionEndAt > fullCycleMs();

        while (endAt <= now && iterations < MAX_CATCH_UP_SESSIONS) {
          lastCompletedMode = mode;
          if (mode === 'pomodoro') {
            applyCompletedPomodoroToTask();
          }

          const next = getNextSessionState(mode, pomodorosCompleted, history, endAt, breakReturnsToFlow);
          completedSessions.push({ mode, endedAt: endAt, nextMode: next.mode });
          pomodorosCompleted = next.pomodorosCompleted;
          history = next.history;
          iterations += 1;

          // Overflow: the pomodoro is recorded now but keeps counting up
          // (mode unchanged) until the user presses Finish.
          if (mode === 'pomodoro' && isOverflowEnabled() && !awayTooLong) {
            // Logged on Finish instead, including the overflow time.
            completedSessions.pop();
            countUpKind = 'overflow';
            break;
          }

          if (!isFocusMode(mode)) breakReturnsToFlow = false;
          mode = next.mode;

          // Sleep cap: away time is never counted as focus or breaks.
          if (awayTooLong || !shouldAutoStartMode(mode)) {
            keepRunning = false;
            break;
          }

          if (mode === 'flow') {
            countUpKind = 'flow';
            break;
          }

          endAt += getDuration(mode) * 1000;
        }

        if (keepRunning && countUpKind === null && endAt <= now) {
          keepRunning = false;
        }

        if (countUpKind !== null) {
          set({
            mode,
            pomodorosCompleted,
            history,
            breakReturnsToFlow,
            isRunning: true,
            sessionEndAt: null,
            timeLeft: 0,
            overflowStartedAt: countUpKind === 'overflow' ? endAt : null,
            flowStartedAt: countUpKind === 'flow' ? endAt : null,
            countUpSeconds: secondsSince(endAt, now),
          });
        } else if (keepRunning) {
          set({
            mode,
            pomodorosCompleted,
            history,
            isRunning: true,
            sessionEndAt: endAt,
            timeLeft: secondsUntil(endAt, now),
          });
        } else {
          set({
            mode,
            pomodorosCompleted,
            history,
            breakReturnsToFlow,
            isRunning: false,
            sessionEndAt: null,
            timeLeft: getDuration(mode),
            countUpSeconds: 0,
            sessionToken: get().sessionToken + 1,
          });
        }

        // Session log hook: one event per completed session, oldest first.
        completedSessions.forEach((session, index) => {
          events.emit('session:completed', {
            ...session,
            continues: index < completedSessions.length - 1 || keepRunning,
          });
        });

        events.emit('timer:complete', lastCompletedMode);
        return keepRunning ? 'running' : 'stopped';
      };

      /** Stop the current session and replace it with `patch` (not running). */
      const stopSession = (patch: Partial<TimeState>) => {
        set({
          ...patch,
          isRunning: false,
          sessionEndAt: null,
          overflowStartedAt: null,
          flowStartedAt: null,
          workerError: null,
          sessionToken: get().sessionToken + 1,
        });
      };

      // --- Focus features: overflow, Flow, honest abandonment ---

      /** Seconds focused so far in an unfinished focus session (0 for breaks). */
      const focusedSecondsInProgress = (now: number): number => {
        const state = get();
        if (state.overflowStartedAt !== null) return 0;
        if (state.mode === 'flow') {
          const seconds = state.isRunning && state.flowStartedAt !== null
            ? secondsSince(state.flowStartedAt, now)
            : state.countUpSeconds;
          return Math.min(seconds, FLOW_CAP_MS / 1000);
        }
        if (state.mode !== 'pomodoro') return 0;
        const remaining =
          state.isRunning && state.sessionEndAt !== null
            ? Math.max(0, Math.ceil((state.sessionEndAt - now) / 1000))
            : state.timeLeft;
        return Math.max(0, getDuration('pomodoro') - remaining);
      };

      /** Report an unfinished focus session that is being thrown away. */
      const emitAbandoned = (now: number) => {
        const { mode } = get();
        const focusedSeconds = focusedSecondsInProgress(now);
        if (focusedSeconds <= 0 || !isFocusMode(mode)) return;
        events.emit('timer:abandoned', {
          mode,
          focusedSeconds,
          endedAt: now,
          commitment: useSettingsStore.getState().commitmentMode === true,
        });
      };

      /**
       * Report an overflowing pomodoro (capped at OVERFLOW_CAP_MS) and log it
       * as one completed session including the extra time. Returns false if
       * there is no overflow.
       */
      const closeOverflow = (now: number): boolean => {
        const { overflowStartedAt, pomodorosCompleted } = get();
        if (overflowStartedAt === null) return false;
        const endedAt = Math.min(now, overflowStartedAt + OVERFLOW_CAP_MS);
        const overflowSeconds = secondsSince(overflowStartedAt, endedAt);
        const focusedSeconds = getDuration('pomodoro') + overflowSeconds;
        events.emit('timer:overflowFinished', { overflowSeconds, focusedSeconds, endedAt });
        events.emit('session:completed', {
          mode: 'pomodoro',
          endedAt,
          nextMode: getScheduledBreakMode(Math.max(0, pomodorosCompleted - 1)),
          continues: false,
          durationSec: focusedSeconds,
        });
        return true;
      };

      /**
       * Before a session is replaced: close overflow, or report the session
       * as stopped (session log) and, for focus, abandoned (honest count).
       */
      const settleCurrentSession = (now: number, outcome: 'abandoned' | 'skipped') => {
        if (closeOverflow(now)) return;
        emitAbandoned(now);
        events.emit('session:stopped', { mode: get().mode, at: now, outcome });
      };

      return {
        timeLeft: getDuration('pomodoro'),
        isRunning: false,
        mode: 'pomodoro',
        pomodorosCompleted: 0,
        history: {},
        sessionEndAt: null,
        sessionToken: 0,
        workerError: null,
        overflowStartedAt: null,
        flowStartedAt: null,
        countUpSeconds: 0,
        breakReturnsToFlow: false,
        flowBreakProposal: null,

        finishOverflow: () => {
          const now = Date.now();
          const { overflowStartedAt, pomodorosCompleted } = get();
          if (overflowStartedAt === null) return;
          closeOverflow(now);
          // pomodorosCompleted already includes this pomodoro (counted at 00:00).
          const nextMode = getScheduledBreakMode(Math.max(0, pomodorosCompleted - 1));
          stopSession({ mode: nextMode, timeLeft: getDuration(nextMode), countUpSeconds: 0 });
          callWorker((worker) => worker.reset());
          if (shouldAutoStartMode(nextMode)) {
            void get().startTimer();
          }
        },

        stopFlow: (at) => {
          const now = typeof at === 'number' ? at : Date.now();
          const state = get();
          if (state.mode !== 'flow') return;
          const focusedSeconds = focusedSecondsInProgress(now);
          if (focusedSeconds <= 0) {
            events.emit('session:stopped', { mode: 'flow', at: now, outcome: 'abandoned' });
            stopSession({ countUpSeconds: 0, timeLeft: 0 });
            callWorker((worker) => worker.reset());
            return;
          }

          const counted = flowCountsAsPomodoro(focusedSeconds, getDuration('pomodoro'));
          if (counted) applyCompletedPomodoroToTask();
          const breakMinutes = getFlowBreakMinutes(focusedSeconds);

          stopSession({
            countUpSeconds: 0,
            timeLeft: 0,
            flowBreakProposal: breakMinutes,
            ...(counted
              ? {
                  pomodorosCompleted: state.pomodorosCompleted + 1,
                  history: updateHistoryForCompletion(state.history, 'flow', now),
                }
              : {}),
          });
          callWorker((worker) => worker.reset());
          events.emit('session:completed', {
            mode: 'flow',
            endedAt: now,
            nextMode: 'flow',
            continues: false,
            durationSec: focusedSeconds,
          });
          events.emit('timer:flowComplete', {
            focusedSeconds,
            breakMinutes,
            countedAsPomodoro: counted,
            endedAt: now,
          });
        },

        startProposedBreak: async () => {
          const minutes = get().flowBreakProposal;
          if (minutes === null) return;
          const breakMode = minutes * 60 >= getDuration('long') ? 'long' : 'short';
          stopSession({
            mode: breakMode,
            timeLeft: minutes * 60,
            countUpSeconds: 0,
            breakReturnsToFlow: true,
            flowBreakProposal: null,
          });
          await get().startTimer();
        },

        dismissFlowBreak: () => set({ flowBreakProposal: null }),

        startTimer: async () => {
          const { isRunning, timeLeft, mode, sessionToken } = get();
          if (isRunning) return;

          if (mode === 'flow') {
            const flowResumedAt = Date.now();
            set({
              isRunning: true,
              sessionEndAt: null,
              overflowStartedAt: null,
              flowStartedAt: flowResumedAt - get().countUpSeconds * 1000,
              flowBreakProposal: null,
              sessionToken: sessionToken + 1,
            });
            events.emit('session:started', { mode, at: flowResumedAt });
            await startWorker();
            return;
          }

          const seconds = timeLeft > 0 ? timeLeft : getDuration(mode);
          const startedAt = Date.now();
          set({
            isRunning: true,
            timeLeft: seconds,
            sessionEndAt: startedAt + seconds * 1000,
            sessionToken: sessionToken + 1,
          });
          events.emit('session:started', { mode, at: startedAt });
          await startWorker();
        },

        pauseTimer: () => {
          const now = Date.now();
          const before = get();
          // Pausing an overflowing pomodoro (Space, tray) finishes it.
          if (before.overflowStartedAt !== null) {
            get().finishOverflow();
            return;
          }
          if (before.mode === 'flow') {
            stopSession({ countUpSeconds: focusedSecondsInProgress(now) });
            if (before.isRunning) events.emit('session:paused', { at: now });
            callWorker((worker) => worker.pause());
            return;
          }
          if (before.isRunning && before.sessionEndAt !== null && before.sessionEndAt <= now) {
            completeElapsedSessions(now);
          }

          const current = get();
          // Completing the elapsed session may have started overflow.
          if (current.overflowStartedAt !== null) return;
          const timeLeft =
            current.isRunning && current.sessionEndAt !== null
              ? secondsUntil(current.sessionEndAt, now)
              : current.timeLeft;

          stopSession({ timeLeft });
          if (current.isRunning) {
            events.emit('session:paused', { at: now });
          }
          callWorker((worker) => worker.pause());
        },

        resetTimer: () => {
          // Resetting an overflowing pomodoro keeps it: it is finished instead.
          if (get().overflowStartedAt !== null) {
            get().finishOverflow();
            return;
          }
          settleCurrentSession(Date.now(), 'abandoned');
          stopSession({ timeLeft: getDuration(get().mode), countUpSeconds: 0 });
          callWorker((worker) => worker.reset());
        },

        resetCycle: () => {
          settleCurrentSession(Date.now(), 'abandoned');
          stopSession({
            countUpSeconds: 0,
            breakReturnsToFlow: false,
            pomodorosCompleted: 0,
            mode: 'pomodoro',
            timeLeft: getDuration('pomodoro'),
          });
          callWorker((worker) => worker.reset());
        },

        setMode: (mode) => {
          settleCurrentSession(Date.now(), 'abandoned');
          stopSession({
            mode,
            timeLeft: getDuration(mode),
            countUpSeconds: 0,
            breakReturnsToFlow: false,
            flowBreakProposal: null,
          });
          callWorker((worker) => worker.reset());
        },

        switchModeWithSkip: (targetMode) => {
          const { mode, pomodorosCompleted, overflowStartedAt } = get();

          // An overflowing pomodoro was already counted at 00:00.
          const shouldIncrement =
            mode === 'pomodoro' && !isFocusMode(targetMode) && overflowStartedAt === null;

          settleCurrentSession(Date.now(), 'skipped');
          stopSession({
            countUpSeconds: 0,
            breakReturnsToFlow: false,
            flowBreakProposal: null,
            pomodorosCompleted: shouldIncrement ? pomodorosCompleted + 1 : pomodorosCompleted,
            mode: targetMode,
            timeLeft: getDuration(targetMode),
          });

          callWorker((worker) => worker.reset());
        },

        tick: (sessionToken) => {
          const state = get();
          if (!state.isRunning) return;
          if (sessionToken !== undefined && sessionToken !== state.sessionToken) return;

          const countUpAnchor = state.overflowStartedAt ?? state.flowStartedAt;
          if (countUpAnchor !== null) {
            if (state.overflowStartedAt !== null && Date.now() - state.overflowStartedAt >= OVERFLOW_CAP_MS) {
              get().finishOverflow();
              return;
            }
            if (state.mode === 'flow' && state.flowStartedAt !== null && Date.now() - state.flowStartedAt >= FLOW_CAP_MS) {
              get().stopFlow(state.flowStartedAt + FLOW_CAP_MS);
              return;
            }
            const countUpSeconds = secondsSince(countUpAnchor, Date.now());
            if (countUpSeconds !== state.countUpSeconds) set({ countUpSeconds });
            return;
          }
          if (state.sessionEndAt === null) return;

          const now = Date.now();
          if (state.sessionEndAt > now) {
            const timeLeft = secondsUntil(state.sessionEndAt, now);
            if (timeLeft !== state.timeLeft) {
              set({ timeLeft });
            }
            return;
          }

          const result = completeElapsedSessions(now);
          if (result === 'running') {
            void startWorker();
          } else if (result === 'stopped') {
            callWorker((worker) => worker.reset());
          }
        },

        syncWithWallClock: async (now = Date.now()) => {
          const { isRunning, sessionEndAt, timeLeft } = get();

          if (!isRunning) {
            return;
          }

          const { overflowStartedAt, flowStartedAt, countUpSeconds } = get();
          const countUpAnchor = overflowStartedAt ?? flowStartedAt;
          if (countUpAnchor !== null) {
            if (overflowStartedAt !== null && now - overflowStartedAt >= OVERFLOW_CAP_MS) {
              get().finishOverflow();
              return;
            }
            if (get().mode === 'flow' && flowStartedAt !== null && now - flowStartedAt >= FLOW_CAP_MS) {
              get().stopFlow(flowStartedAt + FLOW_CAP_MS);
              return;
            }
            const synced = secondsSince(countUpAnchor, now);
            if (synced !== countUpSeconds) set({ countUpSeconds: synced });
            await startWorker();
            return;
          }

          if (sessionEndAt === null) {
            stopSession({});
            callWorker((worker) => worker.reset());
            return;
          }

          if (sessionEndAt > now) {
            const syncedTimeLeft = secondsUntil(sessionEndAt, now);
            if (syncedTimeLeft !== timeLeft) {
              set({ timeLeft: syncedTimeLeft });
            }
            await startWorker();
            return;
          }

          const result = completeElapsedSessions(now);
          if (result === 'running') {
            await startWorker();
          } else {
            callWorker((worker) => worker.reset());
          }
        },

        retryWorker: async () => {
          terminateWorker();
          set({ workerError: null });
          if (get().isRunning) {
            await get().syncWithWallClock();
          }
        },

        applyDurationChange: (previous, next) => {
          const { isRunning, mode, timeLeft } = get();
          if (isRunning || mode === 'flow') return;

          const previousSeconds = previous[mode] * 60;
          const nextSeconds = next[mode] * 60;
          if (previousSeconds === nextSeconds) return;

          // Idle (fresh) session in this mode: show the new duration now.
          // A paused, partly used session keeps its remaining time.
          if (timeLeft === previousSeconds) {
            set({ timeLeft: nextSeconds });
          }
        },
      };
    },
    {
      name: TIME_STORAGE_KEY,
      version: 4,
      storage: createValidatedJSONStorage<PersistedTimeState>(),
      // While running, timeLeft is derived from sessionEndAt, so it is not
      // persisted; together with write de-duplication this avoids rewriting
      // the (potentially large) history every second.
      partialize: (state): PersistedTimeState => ({
        mode: state.mode,
        pomodorosCompleted: state.pomodorosCompleted,
        history: state.history,
        isRunning: state.isRunning,
        sessionEndAt: state.sessionEndAt,
        ...(state.isRunning ? {} : { timeLeft: state.timeLeft }),
        overflowStartedAt: state.overflowStartedAt,
        flowStartedAt: state.flowStartedAt,
        ...(state.isRunning ? {} : { countUpSeconds: state.countUpSeconds }),
        breakReturnsToFlow: state.breakReturnsToFlow,
      }),
      migrate: (persistedState: unknown, version: number): PersistedTimeState =>
        migrateTimeState(persistedState, version),
      merge: (persistedState, currentState) => {
        const data = validatePersisted(TIME_STORAGE_KEY, TimeStoreSchema, persistedState);
        if (!data) return currentState;

        const merged: TimeState = {
          ...currentState,
          ...data,
          overflowStartedAt: data.overflowStartedAt ?? null,
          flowStartedAt: data.flowStartedAt ?? null,
          countUpSeconds: data.countUpSeconds ?? 0,
          breakReturnsToFlow: data.breakReturnsToFlow ?? false,
        };
        const countUpAnchor =
          merged.mode === 'flow'
            ? merged.flowStartedAt
            : merged.mode === 'pomodoro'
              ? merged.overflowStartedAt
              : null;

        if (merged.isRunning && countUpAnchor !== null) {
          // Count-up session (Flow / overflow) survives a reload.
          merged.sessionEndAt = null;
          merged.overflowStartedAt = merged.mode === 'pomodoro' ? countUpAnchor : null;
          merged.flowStartedAt = merged.mode === 'flow' ? countUpAnchor : null;
          merged.countUpSeconds = secondsSince(countUpAnchor, Date.now());
          merged.timeLeft = 0;
        } else if (merged.isRunning && merged.sessionEndAt) {
          // Derived while running; catch-up for an elapsed session is done by syncWithWallClock.
          merged.overflowStartedAt = null;
          merged.flowStartedAt = null;
          merged.timeLeft = secondsUntil(merged.sessionEndAt, Date.now());
        } else {
          merged.isRunning = false;
          merged.sessionEndAt = null;
          merged.overflowStartedAt = null;
          merged.flowStartedAt = null;
          if (data.timeLeft === undefined) {
            merged.timeLeft = getDuration(merged.mode);
          }
        }

        return merged;
      },
    }
  )
);

// Keep the time store in step with duration changes made anywhere
// (settings modal, presets, factory defaults, settings import).
useSettingsStore.subscribe((state, previous) => {
  if (state.durations !== previous.durations) {
    useTimeStore.getState().applyDurationChange(previous.durations, state.durations);
  }
});

// Automatic recovery: when the worker crashes mid-session, recreate it and
// resume from sessionEndAt. If it keeps crashing, show the error state.
let lastAutoRecoveryAt = Number.NEGATIVE_INFINITY;
onWorkerError(() => {
  const state = useTimeStore.getState();
  if (!state.isRunning) return;

  const now = Date.now();
  if (now - lastAutoRecoveryAt < AUTO_RECOVERY_COOLDOWN_MS) {
    useTimeStore.setState({ workerError: WORKER_ERROR_MESSAGE });
    return;
  }
  lastAutoRecoveryAt = now;
  void state.syncWithWallClock(now);
});
