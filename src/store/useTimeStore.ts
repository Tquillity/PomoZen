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
import type { DailyStats, HistoryByDate, TimerMode } from '../types';
import { events } from '../services/event.service';
import { useSettingsStore } from './useSettingsStore';
import { useTaskStore } from './useTaskStore';
import { getDuration } from '../utils/timerDefaults';
import { getScheduledBreakMode } from '../utils/timerSchedule';
import { TimeStoreSchema } from '../utils/persistSchemas';
import { createValidatedJSONStorage, isRecord, validatePersisted } from '../utils/persistence';

export const TIME_STORAGE_KEY = 'pomo-time-storage';

/** How long the worker gets to acknowledge `start()` before it is considered dead. */
export const WORKER_START_TIMEOUT_MS = 3000;

/** Minimum gap between automatic worker recoveries (prevents crash loops). */
const AUTO_RECOVERY_COOLDOWN_MS = 10_000;

/** Upper bound for sessions completed in one catch-up pass. */
const MAX_CATCH_UP_SESSIONS = 100;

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

  return {
    ...history,
    [dayKey]: {
      ...currentStats,
      [mode]: currentStats[mode] + 1,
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
  completedAt: number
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

  return {
    pomodorosCompleted,
    mode: 'pomodoro' as const,
    timeLeft: getDuration('pomodoro'),
    history: updatedHistory,
  };
};

const shouldAutoStartMode = (mode: TimerMode) => {
  const { autoStartBreaks, autoStartPomodoros } = useSettingsStore.getState();
  return mode === 'pomodoro' ? autoStartPomodoros : autoStartBreaks;
};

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
    previous: Record<TimerMode, number>,
    next: Record<TimerMode, number>
  ) => void;
}

type PersistedTimeState = Pick<
  TimeState,
  'mode' | 'pomodorosCompleted' | 'history' | 'isRunning' | 'sessionEndAt'
> & { timeLeft?: number };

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
        const completedSessions: Array<{ mode: TimerMode; endedAt: number; nextMode: TimerMode }> = [];

        while (endAt <= now && iterations < MAX_CATCH_UP_SESSIONS) {
          lastCompletedMode = mode;
          if (mode === 'pomodoro') {
            applyCompletedPomodoroToTask();
          }

          const next = getNextSessionState(mode, pomodorosCompleted, history, endAt);
          completedSessions.push({ mode, endedAt: endAt, nextMode: next.mode });
          mode = next.mode;
          pomodorosCompleted = next.pomodorosCompleted;
          history = next.history;
          iterations += 1;

          if (!shouldAutoStartMode(mode)) {
            keepRunning = false;
            break;
          }

          endAt += getDuration(mode) * 1000;
        }

        if (keepRunning && endAt <= now) {
          keepRunning = false;
        }

        if (keepRunning) {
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
            isRunning: false,
            sessionEndAt: null,
            timeLeft: getDuration(mode),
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
          workerError: null,
          sessionToken: get().sessionToken + 1,
        });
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

        startTimer: async () => {
          const { isRunning, timeLeft, mode, sessionToken } = get();
          if (isRunning) return;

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
          if (before.isRunning && before.sessionEndAt !== null && before.sessionEndAt <= now) {
            completeElapsedSessions(now);
          }

          const current = get();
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
          events.emit('session:stopped', { mode: get().mode, at: Date.now(), outcome: 'abandoned' });
          stopSession({ timeLeft: getDuration(get().mode) });
          callWorker((worker) => worker.reset());
        },

        resetCycle: () => {
          events.emit('session:stopped', { mode: get().mode, at: Date.now(), outcome: 'abandoned' });
          stopSession({
            pomodorosCompleted: 0,
            mode: 'pomodoro',
            timeLeft: getDuration('pomodoro'),
          });
          callWorker((worker) => worker.reset());
        },

        setMode: (mode) => {
          events.emit('session:stopped', { mode: get().mode, at: Date.now(), outcome: 'abandoned' });
          stopSession({ mode, timeLeft: getDuration(mode) });
          callWorker((worker) => worker.reset());
        },

        switchModeWithSkip: (targetMode) => {
          const { mode, pomodorosCompleted } = get();

          const shouldIncrement =
            mode === 'pomodoro' && targetMode !== 'pomodoro';

          events.emit('session:stopped', { mode, at: Date.now(), outcome: 'skipped' });

          stopSession({
            pomodorosCompleted: shouldIncrement ? pomodorosCompleted + 1 : pomodorosCompleted,
            mode: targetMode,
            timeLeft: getDuration(targetMode),
          });

          callWorker((worker) => worker.reset());
        },

        tick: (sessionToken) => {
          const state = get();
          if (!state.isRunning || state.sessionEndAt === null) return;
          if (sessionToken !== undefined && sessionToken !== state.sessionToken) return;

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
          if (isRunning) return;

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
      version: 3,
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
      }),
      migrate: (persistedState: unknown, version: number): PersistedTimeState =>
        migrateTimeState(persistedState, version),
      merge: (persistedState, currentState) => {
        const data = validatePersisted(TIME_STORAGE_KEY, TimeStoreSchema, persistedState);
        if (!data) return currentState;

        const merged: TimeState = { ...currentState, ...data };

        if (merged.isRunning && merged.sessionEndAt) {
          // Derived while running; catch-up for an elapsed session is done by syncWithWallClock.
          merged.timeLeft = secondsUntil(merged.sessionEndAt, Date.now());
        } else {
          merged.isRunning = false;
          merged.sessionEndAt = null;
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
