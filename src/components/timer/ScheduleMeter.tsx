import { useTimeStore } from '../../store/useTimeStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { playClick } from '../../services/sound.service';
import { cn } from '../../utils/cn';
import {
  getCurrentCycleLabel,
  getCurrentScheduleStep,
  getCurrentSessionProgress,
  getNextCycleLabel,
  getScheduleSegments,
  clampLongBreakInterval,
} from '../../utils/timerSchedule';

export const ScheduleMeter = () => {
  const mode = useTimeStore((state) => state.mode);
  const rawPomodorosCompleted = useTimeStore((state) => state.pomodorosCompleted);
  // In overtime the finished pomodoro is already counted, but it is still the
  // session on screen: show it as current until the user finishes overtime.
  const isOverflowing = useTimeStore((state) => state.overflowStartedAt !== null);
  const pomodorosCompleted = isOverflowing && mode === 'pomodoro'
    ? Math.max(0, rawPomodorosCompleted - 1)
    : rawPomodorosCompleted;
  const timeLeft = useTimeStore((state) => state.timeLeft);
  const resetCycle = useTimeStore((state) => state.resetCycle);
  const perCycle = useSettingsStore((state) => clampLongBreakInterval(state.longBreakInterval));

  // Flow is outside the fixed Pomodoro cycle (the timer shows its own caption).
  if (mode === 'flow') return null;

  const currentStep = getCurrentScheduleStep(mode, pomodorosCompleted, perCycle);
  const progress = getCurrentSessionProgress(mode, timeLeft);
  const currentLabel = getCurrentCycleLabel(mode, pomodorosCompleted, perCycle);
  const nextLabel = getNextCycleLabel(mode, pomodorosCompleted, perCycle);
  const segments = getScheduleSegments(perCycle);

  const handleResetCycle = () => {
    playClick();
    resetCycle();
  };

  return (
    <section
      className="w-full max-w-md sm:max-w-lg shrink-0 mb-1 sm:mb-2 md:mb-3"
      aria-label={`Pomodoro cycle progress. ${currentLabel}. Next up: ${nextLabel}.`}
    >
      <div className="flex flex-col gap-1.5 mb-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div className="flex items-center gap-2">
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.18em] text-white/85">
            Cycle Meter
          </p>
          <button
            onClick={handleResetCycle}
            className="text-white/85 hover:text-white transition-colors cursor-pointer text-xs leading-none"
            aria-label="Reset cycle"
            title="Reset cycle"
          >
            ↺
          </button>
        </div>
        <p className="text-[11px] sm:text-xs text-left sm:text-right text-white/85">
          Next: <span className="text-white">{nextLabel}</span>
        </p>
      </div>

      <div
        className={cn('flex', perCycle > 5 ? 'gap-0.5 sm:gap-1' : 'gap-1 sm:gap-2')}
        role="list"
        aria-label="Cycle steps"
      >
        {segments.map((segment, index) => {
          const isComplete = index < currentStep;
          const isCurrent = index === currentStep;
          const fillWidth = isComplete ? 100 : isCurrent ? progress * 100 : 0;

          return (
            <div
              key={segment.key}
              className={cn(
                'flex min-w-0 flex-col gap-1',
                segment.kind === 'focus' ? 'flex-[1.35]' : 'flex-1'
              )}
              role="listitem"
              aria-current={isCurrent ? 'step' : undefined}
              aria-label={`${segment.label}${isCurrent ? ', current step' : isComplete ? ', completed' : ''}`}
              title={segment.label}
            >
              <div className="relative h-2.5 sm:h-3 rounded-full overflow-hidden bg-black/20 border border-white/10">
                <div
                  className={cn(
                    'absolute inset-y-0 left-0 rounded-full transition-[width,opacity] duration-500',
                    isCurrent ? 'bg-white' : 'bg-white/65'
                  )}
                  style={{
                    width: `${fillWidth}%`,
                    opacity: fillWidth === 0 ? 0 : 1,
                  }}
                />
              </div>

              <span
                className={cn(
                  'truncate text-center text-[9px] sm:text-[11px] font-semibold uppercase tracking-wide transition-colors',
                  isCurrent
                    ? 'text-white underline decoration-2 underline-offset-2'
                    : isComplete
                      ? 'text-white/90'
                      : 'text-white/85'
                )}
              >
                {segment.shortLabel}
              </span>
            </div>
          );
        })}
      </div>

      <p className="mt-2 text-[11px] sm:text-sm text-white/85 text-center">
        {currentLabel}
      </p>
    </section>
  );
};
