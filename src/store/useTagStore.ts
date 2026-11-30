/**
 * @fileoverview Tags (projects) that can be assigned to tasks.
 *
 * Sessions inherit the active task's tags when they are logged, which powers
 * the "time by tag" breakdown in the stats modal. Colours come from a fixed
 * palette defined as CSS variables (`--tag-<color>` in index.css).
 *
 * @module useTagStore
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Tag, TagColor } from '../types';
import { TagStoreSchema } from '../utils/persistSchemas';
import { createValidatedJSONStorage, isRecord, validatePersisted } from '../utils/persistence';
import { useTaskStore } from './useTaskStore';
import { useSessionStore } from './useSessionStore';

export const TAGS_STORAGE_KEY = 'pomo-tags-storage';

export const TAG_COLORS: readonly TagColor[] = [
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
];

export const TAG_NAME_MAX = 40;
export const TAG_LIMIT = 100;

/** CSS variable for a tag colour, e.g. `var(--tag-blue)`. */
export const tagColorVar = (color: TagColor) => `var(--tag-${color})`;

type PersistedTagState = Pick<TagState, 'tags'>;

interface TagState {
  tags: Tag[];
  /** Returns the new tag id, or null when the name is empty/duplicate or the limit is reached. */
  addTag: (name: string, color?: TagColor) => string | null;
  /** Returns false when the name is empty or already used by another tag. */
  renameTag: (id: string, name: string) => boolean;
  setTagColor: (id: string, color: TagColor) => void;
  /** Deletes the tag and removes it from every task and logged session. */
  deleteTag: (id: string) => void;
}

const normalizeName = (name: string) => name.trim().replace(/\s+/g, ' ').slice(0, TAG_NAME_MAX);

const isNameTaken = (tags: Tag[], name: string, exceptId?: string) =>
  tags.some((t) => t.id !== exceptId && t.name.toLowerCase() === name.toLowerCase());

export const migrateTagState = (persistedState: unknown, version: number): PersistedTagState => {
  void version;
  return (isRecord(persistedState) ? persistedState : {}) as PersistedTagState;
};

export const useTagStore = create<TagState>()(
  persist(
    (set, get) => ({
      tags: [],

      addTag: (rawName, color) => {
        const name = normalizeName(rawName);
        const { tags } = get();
        if (!name || isNameTaken(tags, name) || tags.length >= TAG_LIMIT) return null;
        const tag: Tag = {
          id: crypto.randomUUID(),
          name,
          color: color ?? TAG_COLORS[tags.length % TAG_COLORS.length],
        };
        set({ tags: [...tags, tag] });
        return tag.id;
      },

      renameTag: (id, rawName) => {
        const name = normalizeName(rawName);
        const { tags } = get();
        if (!name || isNameTaken(tags, name, id)) return false;
        set({ tags: tags.map((t) => (t.id === id ? { ...t, name } : t)) });
        return true;
      },

      setTagColor: (id, color) =>
        set((state) => ({ tags: state.tags.map((t) => (t.id === id ? { ...t, color } : t)) })),

      deleteTag: (id) => {
        set((state) => ({ tags: state.tags.filter((t) => t.id !== id) }));
        const { tasks, setTaskTags } = useTaskStore.getState();
        tasks.forEach((task) => {
          if (task.tagIds?.includes(id)) {
            setTaskTags(task.id, task.tagIds.filter((tagId) => tagId !== id));
          }
        });
        useSessionStore.getState().removeTagFromSessions(id);
      },
    }),
    {
      name: TAGS_STORAGE_KEY,
      version: 1,
      storage: createValidatedJSONStorage<PersistedTagState>(),
      partialize: (state): PersistedTagState => ({ tags: state.tags }),
      migrate: (persistedState: unknown, version: number): PersistedTagState =>
        migrateTagState(persistedState, version),
      merge: (persistedState, currentState) => {
        const data = validatePersisted(TAGS_STORAGE_KEY, TagStoreSchema, persistedState);
        if (!data) return currentState;
        return { ...currentState, tags: data.tags ?? currentState.tags };
      },
    }
  )
);
