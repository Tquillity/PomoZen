import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Task } from '../types';
import { TaskStoreSchema } from '../utils/persistSchemas';
import { createValidatedJSONStorage, validatePersisted } from '../utils/persistence';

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

      clearCompletedTasks: () => set((state) => ({
        tasks: state.tasks.filter((t) => !t.completed),
        activeTaskId: state.activeTaskId && state.tasks.find(t => t.id === state.activeTaskId)?.completed ? null : state.activeTaskId
      }))
    }),
    {
      name: TASKS_STORAGE_KEY,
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

