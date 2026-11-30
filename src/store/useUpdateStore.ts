import { create } from 'zustand';

export type UpdateStatus = 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'error';

interface UpdateState {
  status: UpdateStatus;
  version: string | null;
  notes: string | null;
  progress: number;
  error: string | null;
  dismissed: boolean;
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
  setState: (partial) => set(partial),
}));
