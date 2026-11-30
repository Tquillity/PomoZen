import { create } from 'zustand';

export type UpdateStatus = 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'error';

/** Result of the last update check (for "You're up to date"). */
export type UpdateCheckOutcome = 'up-to-date' | 'available' | 'error';

interface UpdateState {
  status: UpdateStatus;
  version: string | null;
  notes: string | null;
  progress: number;
  error: string | null;
  dismissed: boolean;
  lastOutcome: UpdateCheckOutcome | null;
  lastCheckedAt: number | null;
  setState: (partial: Partial<Omit<UpdateState, 'setState'>>) => void;
}

// Desktop-only, not persisted: describes the auto-update lifecycle.
export const useUpdateStore = create<UpdateState>((set) => ({
  status: 'idle',
  version: null,
  notes: null,
  progress: 0,
  error: null,
  dismissed: false,
  lastOutcome: null,
  lastCheckedAt: null,
  setState: (partial) => set(partial),
}));
