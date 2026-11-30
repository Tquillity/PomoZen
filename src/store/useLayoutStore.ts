/**
 * @fileoverview Movable layout blocks on wide screens. Each block (header,
 * left, center, right) keeps a drag offset from its grid position. While
 * `locked`, blocks cannot be moved.
 *
 * @module useLayoutStore
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { LayoutStoreSchema } from '../utils/persistSchemas';
import { createValidatedJSONStorage, validatePersisted } from '../utils/persistence';
import type { SnapGuide } from '../utils/layoutSnap';

export const LAYOUT_STORAGE_KEY = 'pomo-layout-storage';

export type LayoutBlockId = 'header' | 'left' | 'center' | 'right' | 'breakIdea';

export interface LayoutOffset {
  x: number;
  y: number;
}

interface LayoutState {
  locked: boolean;
  /** Daily goal card sits under the timer (two columns) instead of its own column. */
  goalDocked: boolean;
  offsets: Partial<Record<LayoutBlockId, LayoutOffset>>;
  setLocked: (locked: boolean) => void;
  toggleLocked: () => void;
  setOffset: (id: LayoutBlockId, offset: LayoutOffset) => void;
  setGoalDocked: (docked: boolean) => void;
  /** Snap guides shown while a block is dragged (not persisted). */
  guides: SnapGuide[];
  setGuides: (guides: SnapGuide[]) => void;
  resetLayout: () => void;
}

type PersistedLayoutState = Pick<LayoutState, 'locked' | 'goalDocked' | 'offsets'>;

export const useLayoutStore = create<LayoutState>()(
  persist(
    (set) => ({
      locked: true,
      goalDocked: false,
      offsets: {},
      guides: [],
      setGuides: (guides) => set({ guides }),
      setLocked: (locked) => set({ locked }),
      toggleLocked: () => set((s) => ({ locked: !s.locked })),
      setOffset: (id, offset) =>
        set((s) => ({ offsets: { ...s.offsets, [id]: { x: Math.round(offset.x), y: Math.round(offset.y) } } })),
      // Docking or undocking moves the card to a new grid cell, so its old offset no longer applies.
      setGoalDocked: (goalDocked) =>
        set((s) => {
          const offsets = { ...s.offsets };
          delete offsets.left;
          return { goalDocked, offsets };
        }),
      resetLayout: () => set({ offsets: {}, goalDocked: false }),
    }),
    {
      name: LAYOUT_STORAGE_KEY,
      version: 1,
      storage: createValidatedJSONStorage<PersistedLayoutState>(),
      partialize: (state): PersistedLayoutState => ({ locked: state.locked, goalDocked: state.goalDocked, offsets: state.offsets }),
      merge: (persistedState, currentState) => {
        const data = validatePersisted(LAYOUT_STORAGE_KEY, LayoutStoreSchema, persistedState);
        if (!data) return currentState;
        return {
          ...currentState,
          locked: data.locked ?? currentState.locked,
          goalDocked: data.goalDocked ?? false,
          offsets: data.offsets ?? {},
        };
      },
    }
  )
);
