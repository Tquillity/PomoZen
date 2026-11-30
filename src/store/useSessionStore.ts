/**
 * @fileoverview On-device session log.
 *
 * Records every focus/break session with its real (pause-excluded) running
 * time. The timer store only emits events (`session:*` on the event bus); this
 * store turns them into records, so the timer logic stays untouched.
 *
 * - Completed sessions are always logged.
 * - Sessions stopped early (reset, mode switch, skip) are logged when they ran
 *   for at least MIN_PARTIAL_SESSION_SEC.
 * - Storage is capped: records older than SESSION_RETENTION_DAYS are dropped,
 *   and at most SESSION_MAX_RECORDS are kept (oldest dropped first).
 *
 * Older app versions kept only daily counts (`history` in the time store);
 * those are left as they are and no per-session data is invented for them.
 *
 * @module useSessionStore
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SessionOutcome, SessionRating, SessionRecord, TimerMode } from '../types';
import { isFocusMode } from '../types';
import { events } from '../services/event.service';
import type { SessionCompleteEvent, SessionStopEvent } from '../services/event.service';
import { MAX_SESSION_DURATION_SEC, SessionStoreSchema } from '../utils/persistSchemas';
import { createValidatedJSONStorage, isRecord, validatePersisted } from '../utils/persistence';
import { getDuration } from '../utils/timerDefaults';
import { useTaskStore } from './useTaskStore';

export const SESSIONS_STORAGE_KEY = 'pomo-sessions-storage';

/** Partly-run sessions shorter than this are not logged. */
export const MIN_PARTIAL_SESSION_SEC = 60;
/** Records older than this are compacted away. */
export const SESSION_RETENTION_DAYS = 730;
/** Hard cap so a heavy user never fills localStorage (~200 bytes per record). */
export const SESSION_MAX_RECORDS = 15_000;
export const SESSION_NOTE_MAX = 500;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The session currently on the timer (not yet logged). */
export interface InProgressSession {
  mode: TimerMode;
  startedAt: number;
  accumulatedMs: number;
  /** Wall-clock time the current running stretch began; null while paused. */
  runningSince: number | null;
}

export interface ManualSessionInput {
  start: number;
  durationSec: number;
  mode: TimerMode;
  taskId?: string;
  note?: string;
  outcome?: SessionOutcome;
}

export type SessionPatch = Partial<
  Pick<SessionRecord, 'start' | 'durationSec' | 'mode' | 'outcome' | 'taskId' | 'rating' | 'note'>
>;

interface SessionState {
  sessions: SessionRecord[];
  current: InProgressSession | null;
  /** Show the post-focus reflection card (default on). */
  reflectionPromptEnabled: boolean;
  /** Id of the just-completed focus session awaiting a reflection. Not persisted. */
  pendingReflectionId: string | null;

  handleStarted: (mode: TimerMode, at: number) => void;
  handlePaused: (at: number) => void;
  handleCompleted: (event: SessionCompleteEvent) => void;
  handleStopped: (event: SessionStopEvent) => void;

  addManualSession: (input: ManualSessionInput) => string | null;
  updateSession: (id: string, patch: SessionPatch) => void;
  deleteSession: (id: string) => void;
  rateSession: (id: string, rating: SessionRating, note?: string) => void;
  dismissReflection: () => void;
  setReflectionPromptEnabled: (enabled: boolean) => void;
  removeTagFromSessions: (tagId: string) => void;
}

type PersistedSessionState = Pick<SessionState, 'sessions' | 'current' | 'reflectionPromptEnabled'>;

const cleanNote = (note: string | undefined) => {
  const trimmed = note?.trim().slice(0, SESSION_NOTE_MAX);
  return trimmed ? trimmed : undefined;
};

/** Task id, title snapshot and tags for a task (the active one by default). */
const getTaskContext = (taskId?: string | null) => {
  const { tasks, activeTaskId } = useTaskStore.getState();
  const id = taskId === undefined ? activeTaskId : taskId;
  const task = id ? tasks.find((t) => t.id === id) : undefined;
  if (!task) return {};
  return {
    taskId: task.id,
    taskTitle: task.title,
    ...(task.tagIds && task.tagIds.length > 0 ? { tagIds: [...task.tagIds] } : {}),
  };
};

/**
 * Drop records older than the retention window and enforce the record cap.
 * Keeps the list sorted by start time (oldest first).
 */
export const compactSessions = (sessions: SessionRecord[], now: number = Date.now()) => {
  const cutoff = now - SESSION_RETENTION_DAYS * DAY_MS;
  const kept = sessions.filter((s) => s.end >= cutoff).sort((a, b) => a.start - b.start);
  return kept.length > SESSION_MAX_RECORDS ? kept.slice(kept.length - SESSION_MAX_RECORDS) : kept;
};

/** Keeps a record inside the schema, or a backup with it could not be re-imported. */
const clampDuration = (sec: number) => Math.min(Math.max(0, sec), MAX_SESSION_DURATION_SEC);

const elapsedMs = (current: InProgressSession, at: number) =>
  current.accumulatedMs + (current.runningSince === null ? 0 : Math.max(0, at - current.runningSince));

const omitUndefined = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;

export const migrateSessionState = (persistedState: unknown, version: number): PersistedSessionState => {
  void version;
  return (isRecord(persistedState) ? persistedState : {}) as PersistedSessionState;
};

export const useSessionStore = create<SessionState>()(
  persist(
    (set, get) => {
      const append = (record: SessionRecord, extra: Partial<SessionState> = {}) => {
        set({ sessions: compactSessions([...get().sessions, record], Math.max(Date.now(), record.end)), ...extra });
      };

      return {
        sessions: [],
        current: null,
        reflectionPromptEnabled: true,
        pendingReflectionId: null,

        handleStarted: (mode, at) => {
          const { current } = get();
          if (current && current.mode === mode && current.runningSince === null) {
            set({ current: { ...current, runningSince: at } });
            return;
          }
          // Fresh session (a stale in-progress entry, if any, is discarded).
          set({ current: { mode, startedAt: at, accumulatedMs: 0, runningSince: at } });
        },

        handlePaused: (at) => {
          const { current } = get();
          if (!current || current.runningSince === null) return;
          set({ current: { ...current, accumulatedMs: elapsedMs(current, at), runningSince: null } });
        },

        handleCompleted: ({ mode, endedAt, nextMode, continues, durationSec: eventDurationSec }) => {
          const { current, reflectionPromptEnabled } = get();
          const tracked = current && current.mode === mode ? current : null;
          const durationSec = clampDuration(tracked
            ? Math.round(elapsedMs(tracked, endedAt) / 1000)
            : (eventDurationSec ?? getDuration(mode)));
          const record: SessionRecord = {
            id: crypto.randomUUID(),
            start: tracked ? tracked.startedAt : endedAt - durationSec * 1000,
            end: endedAt,
            mode,
            durationSec,
            outcome: 'completed',
            ...getTaskContext(),
          };
          append(record, {
            // The next session (if auto-started) began exactly when this one ended.
            current: continues
              ? { mode: nextMode, startedAt: endedAt, accumulatedMs: 0, runningSince: endedAt }
              : null,
            ...(isFocusMode(mode) && reflectionPromptEnabled ? { pendingReflectionId: record.id } : {}),
          });
        },

        handleStopped: ({ mode, at, outcome }) => {
          const { current } = get();
          if (!current) return;
          const durationSec = clampDuration(Math.round(elapsedMs(current, at) / 1000));
          if (current.mode !== mode || durationSec < MIN_PARTIAL_SESSION_SEC) {
            set({ current: null });
            return;
          }
          append(
            { id: crypto.randomUUID(), start: current.startedAt, end: at, mode, durationSec, outcome, ...getTaskContext() },
            { current: null }
          );
        },

        addManualSession: ({ start, durationSec, mode, taskId, note, outcome }) => {
          if (!Number.isFinite(start) || !Number.isFinite(durationSec) || durationSec <= 0) return null;
          const seconds = Math.min(Math.round(durationSec), 24 * 3600);
          const record: SessionRecord = omitUndefined({
            id: crypto.randomUUID(),
            start: Math.round(start),
            end: Math.round(start) + seconds * 1000,
            mode,
            durationSec: seconds,
            outcome: outcome ?? 'completed',
            ...getTaskContext(taskId ?? null),
            note: cleanNote(note),
            manual: true,
          });
          append(record);
          return record.id;
        },

        updateSession: (id, patch) => {
          set((state) => ({
            sessions: state.sessions
              .map((s) => {
                if (s.id !== id) return s;
                const next: SessionRecord = { ...s };
                if (patch.mode) next.mode = patch.mode;
                if (patch.outcome) next.outcome = patch.outcome;
                if (patch.start !== undefined && Number.isFinite(patch.start)) next.start = Math.round(patch.start);
                if (patch.durationSec !== undefined && Number.isFinite(patch.durationSec) && patch.durationSec > 0) {
                  next.durationSec = Math.min(Math.round(patch.durationSec), 24 * 3600);
                }
                if ('rating' in patch) next.rating = patch.rating;
                if ('note' in patch) next.note = cleanNote(patch.note);
                if ('taskId' in patch && patch.taskId !== s.taskId) {
                  delete next.taskId;
                  delete next.taskTitle;
                  delete next.tagIds;
                  Object.assign(next, getTaskContext(patch.taskId ?? null));
                }
                if (patch.start !== undefined || patch.durationSec !== undefined) {
                  next.end = next.start + next.durationSec * 1000;
                }
                return omitUndefined(next);
              })
              .sort((a, b) => a.start - b.start),
          }));
        },

        deleteSession: (id) =>
          set((state) => ({
            sessions: state.sessions.filter((s) => s.id !== id),
            pendingReflectionId: state.pendingReflectionId === id ? null : state.pendingReflectionId,
          })),

        rateSession: (id, rating, note) => {
          get().updateSession(id, note === undefined ? { rating } : { rating, note });
          if (get().pendingReflectionId === id) set({ pendingReflectionId: null });
        },

        dismissReflection: () => set({ pendingReflectionId: null }),

        setReflectionPromptEnabled: (enabled) =>
          set({ reflectionPromptEnabled: enabled, ...(enabled ? {} : { pendingReflectionId: null }) }),

        removeTagFromSessions: (tagId) =>
          set((state) => ({
            sessions: state.sessions.map((s) => {
              if (!s.tagIds?.includes(tagId)) return s;
              const tagIds = s.tagIds.filter((t) => t !== tagId);
              const { tagIds: _old, ...rest } = s;
              void _old;
              return tagIds.length > 0 ? { ...rest, tagIds } : rest;
            }),
          })),
      };
    },
    {
      name: SESSIONS_STORAGE_KEY,
      version: 1,
      storage: createValidatedJSONStorage<PersistedSessionState>(),
      partialize: (state): PersistedSessionState => ({
        sessions: state.sessions,
        current: state.current,
        reflectionPromptEnabled: state.reflectionPromptEnabled,
      }),
      migrate: (persistedState: unknown, version: number): PersistedSessionState =>
        migrateSessionState(persistedState, version),
      merge: (persistedState, currentState) => {
        const data = validatePersisted(SESSIONS_STORAGE_KEY, SessionStoreSchema, persistedState);
        if (!data) return currentState;
        return {
          ...currentState,
          sessions: compactSessions(data.sessions ?? currentState.sessions),
          current: data.current ?? null,
          reflectionPromptEnabled: data.reflectionPromptEnabled ?? currentState.reflectionPromptEnabled,
        };
      },
    }
  )
);

/**
 * Wire the store to the timer's session events. Called once at module load;
 * returns an unsubscribe function (used by tests).
 */
export const connectSessionRecorder = () => {
  const offs = [
    events.on('session:started', ({ mode, at }) => useSessionStore.getState().handleStarted(mode, at)),
    events.on('session:paused', ({ at }) => useSessionStore.getState().handlePaused(at)),
    events.on('session:completed', (event) => useSessionStore.getState().handleCompleted(event)),
    events.on('session:stopped', (event) => useSessionStore.getState().handleStopped(event)),
  ];
  return () => offs.forEach((off) => off());
};

connectSessionRecorder();
