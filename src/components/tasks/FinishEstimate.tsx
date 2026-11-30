import { useShallow } from 'zustand/react/shallow';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useTaskStore } from '../../store/useTaskStore';
import { useTimeStore } from '../../store/useTimeStore';
import { useMinuteClock } from '../../hooks/useMinuteClock';
import {
  estimateFinishTime,
  formatFinishTime,
  getRemainingPomodoros,
} from '../../utils/taskPlanner';
import { clampLongBreakInterval } from '../../utils/timerSchedule';

/**
 * "Finish at HH:MM": when today's remaining estimated pomodoros would be done,
 * including breaks and the long-break cycle. Re-renders at most about once a
 * minute (never on every tick).
 */
export const FinishEstimate = () => {
  const now = useMinuteClock();
  const remaining = useTaskStore((state) => getRemainingPomodoros(state.tasks));
  const { durations, longBreakInterval } = useSettingsStore(
    useShallow((state) => ({
      durations: state.durations,
      longBreakInterval: state.longBreakInterval,
    }))
  );
  const { mode, pomodorosCompleted, minutesLeft } = useTimeStore(
    useShallow((state) => ({
      mode: state.mode,
      pomodorosCompleted: state.pomodorosCompleted,
      minutesLeft: Math.ceil(state.timeLeft / 60),
    }))
  );

  if (remaining === 0) return null;

  const finishAt = estimateFinishTime({
    remainingPomodoros: remaining,
    durations,
    longBreakInterval: clampLongBreakInterval(longBreakInterval),
    pomodorosCompleted,
    mode,
    timeLeft: minutesLeft * 60,
    now,
  });
  if (finishAt === null) return null;

  const label = formatFinishTime(finishAt, now);

  return (
    <p className="mb-4 text-center text-sm text-white/90" aria-live="off">
      <span className="font-semibold text-white">Finish at {label}</span>
      <span className="text-white/80">
        {' '}· {remaining} {remaining === 1 ? 'pomodoro' : 'pomodoros'} left, breaks included
      </span>
    </p>
  );
};
