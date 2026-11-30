import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Task } from '../types';
import { TaskStoreSchema } from '../utils/persistSchemas';
import { createValidatedJSONStorage, isRecord, validatePersisted } from '../utils/persistence';

export const TASKS_STORAGE_KEY = 'pomo-tasks-storage';

type PersistedTaskState = Pick<TaskState, 'tasks' | 'activeTaskId'>;

/**
 * v0 -> v1: tasks gained an optional `tagIds` field. Nothing to convert;
 * the result is validated (and salvaged) by `merge` afterwards.
 */
export const migrateTaskState = (persistedState: unknown, version: number): PersistedTaskState => {
  const state = isRecord(persistedState) ? persistedState : {};
  void version;
  return state as PersistedTaskState;
};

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
  /** Replace the tags of a task (empty list removes them). */
  setTaskTags: (id: string, tagIds: string[]) => void;
}

export const useTaskStore = create<TaskState>()(
  persist(
    (set) => ({
      tasks: [],
      activeTaskId: null,

      addTask: (title, est) => set((state) => ({
        tasks: [...state.tasks, {
          id: crypto.randomUUID(),
          title: title.trim().slice(0, 100),
          completed: false,
          estPomodoros: est,
          actPomodoros: 0
        }]
      })),

      deleteTask: (id) => set((state) => ({
        tasks: state.tasks.filter((t) => t.id !== id),
        activeTaskId: state.activeTaskId === id ? null : state.activeTaskId
      })),

      toggleTask: (id) => set((state) => ({
        tasks: state.tasks.map((t) => t.id === id ? { ...t, completed: !t.completed } : t)
      })),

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

      clearCompletedTasks: () => set((state) => ({
        tasks: state.tasks.filter((t) => !t.completed),
        activeTaskId: state.activeTaskId && state.tasks.find(t => t.id === state.activeTaskId)?.completed ? null : state.activeTaskId
      }))
    }),
    {
      name: TASKS_STORAGE_KEY,
      version: 1,
      migrate: (persistedState: unknown, version: number): PersistedTaskState =>
        migrateTaskState(persistedState, version),
      storage: createValidatedJSONStorage<PersistedTaskState>(),
      partialize: (state): PersistedTaskState => ({
        tasks: state.tasks,
        activeTaskId: state.activeTaskId
      }),
      merge: (persistedState, currentState) => {
        const data = validatePersisted(TASKS_STORAGE_KEY, TaskStoreSchema, persistedState);
        if (!data) return currentState;
        const tasks = data.tasks ?? currentState.tasks;
        const activeTaskId =
          data.activeTaskId && tasks.some((t) => t.id === data.activeTaskId)
            ? data.activeTaskId
            : null;
        return { ...currentState, tasks, activeTaskId };
      }
    }
  )
);

