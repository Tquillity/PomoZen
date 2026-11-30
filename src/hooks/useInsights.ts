/**
 * @fileoverview Derived stats for the stats modal (pure calculations live in
 * utils/sessionInsights; this hook only wires them to the stores).
 */

import { useMemo } from 'react';
import { useSessionStore } from '../store/useSessionStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTaskStore } from '../store/useTaskStore';
import { useTimeStore } from '../store/useTimeStore';
import { getDailyTotals } from '../utils/sessionInsights';

/** Per-day focus/break seconds (real where logged, estimated for older days). */
export const useDailyTotals = () => {
  const history = useTimeStore((state) => state.history);
  const sessions = useSessionStore((state) => state.sessions);
  const durations = useSettingsStore((state) => state.durations);
  // Recomputed only when the underlying data changes; the modal re-renders often.
  return useMemo(() => getDailyTotals(history, sessions, durations), [history, sessions, durations]);
};

export const useInsightSources = () => ({
  totals: useDailyTotals(),
  sessions: useSessionStore((state) => state.sessions),
  tasks: useTaskStore((state) => state.tasks),
});
