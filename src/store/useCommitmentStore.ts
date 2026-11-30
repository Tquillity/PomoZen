import { create } from 'zustand';
import type { TimerMode } from '../types';

/** An action that would give up the current focus session. */
export type GiveUpAction =
  | { kind: 'reset' }
  | { kind: 'skip' }
  | { kind: 'switch'; target: TimerMode };

interface CommitmentState {
  /** Action waiting for "Give up this session?" confirmation. Not persisted. */
  pending: GiveUpAction | null;
  request: (action: GiveUpAction) => void;
  clear: () => void;
}

export const useCommitmentStore = create<CommitmentState>()((set) => ({
  pending: null,
  request: (action) => set({ pending: action }),
  clear: () => set({ pending: null }),
}));
