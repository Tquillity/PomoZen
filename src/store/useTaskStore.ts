import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Task } from '../types';
import { TaskStoreSchema } from '../utils/persistSchemas';
import { createValidatedJSONStorage, isRecord, validatePersisted } from '../utils/persistence';
import { getDayKey, getVisibleTasks, reorderTasks, rolloverTasks } from '../utils/taskPlanner';

export const TASKS_STORAGE_KEY = 'pomo-tasks-storage';

type PersistedTaskState = Pick<TaskState, 'tasks' | 'activeTaskId'>;

interface TaskState {
  tasks: Task[];
  activeTaskId: string | null;
  addTask: (title: string, est: number) => void;
  deleteTask: (id: string) => void;
  toggleTask: (id: string) => void;
  setActiveTask: (id: string | null) => void;
  updateActPomo: (id: string) => void; // Increment actual pomodoros for a task
  clearTasks: () => void;
  clearCompletedTasks: () => void;
  /** Move a visible task to `toIndex` among today's (visible) tasks. */
  moveTask: (id: string, toIndex: number) => void;
  /** Move a visible task up (-1) or down (+1). */
  moveTaskBy: (id: string, delta: number) => void;
  /** Carry unfinished tasks over to `today` and archive older completed ones. */
  rolloverToDay: (today?: string) => void;
  /** Replace the tags of a task (empty list removes them). */
  setTaskTags: (id: string, tagIds: string[]) => void;
}

/** Drop the active task when it is gone or archived. */
const keepActiveId = (tasks: Task[], activeTaskId: string | null) =>
  activeTaskId && tasks.some((t) => t.id === activeTaskId && !t.archived)
    ? activeTaskId
    : null;

/**
 * Migrate persisted tasks from older versions.
 * v0 -> v1: tasks gain `plannedFor` (the day they are first loaded).
 */
export const migrateTaskState = (persistedState: unknown, version: number): unknown => {
  if (!isRecord(persistedState)) return {};
  if (version < 1 && Array.isArray(persistedState.tasks)) {
    const today = getDayKey();
    return {
      ...persistedState,
      tasks: persistedState.tasks.map((task: unknown) =>
        isRecord(task) && typeof task.plannedFor !== 'string'
          ? { ...task, plannedFor: today }
          : task
      ),
    };
  }
  return persistedState;
};

export const useTaskStore = create<TaskState>()(
  persist(
    (set, get) => ({
      tasks: [],
      activeTaskId: null,

      addTask: (title, est) => set((state) => ({
        tasks: [...state.tasks, {
          id: crypto.randomUUID(),
          title: title.trim().slice(0, 100),
          completed: false,
          estPomodoros: est,
          actPomodoros: 0,
          plannedFor: getDayKey(),
        }]
      })),

      deleteTask: (id) => set((state) => ({
        tasks: state.tasks.filter((t) => t.id !== id),
        activeTaskId: state.activeTaskId === id ? null : state.activeTaskId
      })),

      toggleTask: (id) => set((state) => {
        const target = state.tasks.find((t) => t.id === id);
        const completing = target ? !target.completed : false;
        return {
          tasks: state.tasks.map((t) => t.id === id ? { ...t, completed: !t.completed } : t),
          // A finished task stops collecting pomodoros.
          activeTaskId: completing && state.activeTaskId === id ? null : state.activeTaskId,
        };
      }),

      setActiveTask: (id) => set({ activeTaskId: id }),
      
      updateActPomo: (id) => set((state) => ({
        tasks: state.tasks.map((t) => t.id === id ? { ...t, actPomodoros: t.actPomodoros + 1 } : t)
      })),

      clearTasks: () => set({ tasks: [], activeTaskId: null }),

      setTaskTags: (id, tagIds) => set((state) => ({
        tasks: state.tasks.map((t) => {
          if (t.id !== id) return t;
          const unique = Array.from(new Set(tagIds));
          if (unique.length === 0) {
            const { tagIds: _removed, ...rest } = t;
            void _removed;
            return rest;
          }
          return { ...t, tagIds: unique };
        })
      })),


      // Archived (earlier days') tasks are kept: they still count in insights.
      clearCompletedTasks: () => set((state) => ({
        tasks: state.tasks.filter((t) => !t.completed || t.archived),
        activeTaskId: state.activeTaskId && state.tasks.find(t => t.id === state.activeTaskId)?.completed ? null : state.activeTaskId
      })),

      moveTask: (id, toIndex) => {
        const { tasks } = get();
        const next = reorderTasks(tasks, id, toIndex);
        if (next !== tasks) set({ tasks: next });
      },

      moveTaskBy: (id, delta) => {
        const visible = getVisibleTasks(get().tasks);
        const index = visible.findIndex((t) => t.id === id);
        if (index === -1) return;
        get().moveTask(id, index + delta);
      },

      rolloverToDay: (today = getDayKey()) => {
        const { tasks, activeTaskId } = get();
        const result = rolloverTasks(tasks, today);
        if (!result.changed) return;
        set({ tasks: result.tasks, activeTaskId: keepActiveId(result.tasks, activeTaskId) });
      }
    }),
    {
      name: TASKS_STORAGE_KEY,
      version: 1,
      storage: createValidatedJSONStorage<PersistedTaskState>(),
      partialize: (state): PersistedTaskState => ({
        tasks: state.tasks,
        activeTaskId: state.activeTaskId
      }),
      migrate: (persistedState: unknown, version: number) =>
        migrateTaskState(persistedState, version) as PersistedTaskState,
      merge: (persistedState, currentState) => {
        const data = validatePersisted(TASKS_STORAGE_KEY, TaskStoreSchema, persistedState);
        if (!data) return currentState;
        const stored = data.tasks ?? currentState.tasks;
        // Reopening the app on a new day carries yesterday's plan over.
        const tasks = rolloverTasks(stored, getDayKey()).tasks;
        const activeTaskId = keepActiveId(tasks, data.activeTaskId ?? null);
        return { ...currentState, tasks, activeTaskId };
      }
    }
  )
);
