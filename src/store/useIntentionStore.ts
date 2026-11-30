/**
 * @fileoverview The user's stated intention for the current focus session
 * ("What will you do?"). Kept out of useTimeStore on purpose; the desktop
 * tray can read `currentIntention` from here.
 *
 * @module useIntentionStore
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { INTENTION_MAX_LENGTH, IntentionStoreSchema } from '../utils/persistSchemas';
import { createValidatedJSONStorage, validatePersisted } from '../utils/persistence';

export const INTENTION_STORAGE_KEY = 'pomo-intention-storage';

interface IntentionState {
  /** What the user is typing before the session starts. */
  draft: string;
  /** Intention of the running/paused focus session; null when none. */
  currentIntention: string | null;
  setDraft: (draft: string) => void;
  /** Lock in the intention for a starting session (falls back to `fallback`). */
  commitIntention: (fallback: string) => void;
  /** End the session's intention. With `keepAsDraft`, it is offered again. */
  clearIntention: (keepAsDraft?: boolean) => void;
}

type PersistedIntentionState = Pick<IntentionState, 'draft' | 'currentIntention'>;

const clean = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, INTENTION_MAX_LENGTH);

export const useIntentionStore = create<IntentionState>()(
  persist(
    (set, get) => ({
      draft: '',
      currentIntention: null,

      setDraft: (draft) => set({ draft: draft.slice(0, INTENTION_MAX_LENGTH) }),

      commitIntention: (fallback) => {
        const intention = clean(get().draft) || clean(fallback);
        set({ currentIntention: intention || null, draft: '' });
      },

      clearIntention: (keepAsDraft = false) => {
        const { currentIntention, draft } = get();
        if (currentIntention === null && !keepAsDraft) return;
        set({
          currentIntention: null,
          draft: keepAsDraft && currentIntention ? currentIntention : draft,
        });
      },
    }),
    {
      name: INTENTION_STORAGE_KEY,
      version: 1,
      storage: createValidatedJSONStorage<PersistedIntentionState>(),
      partialize: (state): PersistedIntentionState => ({
        draft: state.draft,
        currentIntention: state.currentIntention,
      }),
      merge: (persistedState, currentState) => {
        const data = validatePersisted(INTENTION_STORAGE_KEY, IntentionStoreSchema, persistedState);
        if (!data) return currentState;
        return {
          ...currentState,
          draft: data.draft ?? currentState.draft,
          currentIntention: data.currentIntention ?? null,
        };
      },
    }
  )
);
