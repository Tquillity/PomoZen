import { useTimeStore } from '../../store/useTimeStore';
import { formatTime } from '../../utils/timeUtils';
import { describeDuration, describeOverflow, formatCountUp, formatOverflow } from '../../utils/focusModes';

export const TimerDisplay = () => {
  const timeLeft = useTimeStore(state => state.timeLeft);
  const isRunning = useTimeStore(state => state.isRunning);
  const isFlow = useTimeStore(state => state.mode === 'flow');
  const inOverflow = useTimeStore(state => typeof state.overflowStartedAt === 'number');
  const countUpSeconds = useTimeStore(state => state.countUpSeconds ?? 0);

  const text = inOverflow
    ? formatOverflow(countUpSeconds)
    : isFlow
      ? formatCountUp(countUpSeconds)
      : formatTime(timeLeft);
  const label = inOverflow
    ? describeOverflow(countUpSeconds)
    : isFlow
      ? `${describeDuration(countUpSeconds)} in flow`
      : undefined;
  const caption = inOverflow ? 'Overtime — press Finish when ready' : isFlow ? 'Flow — counting up' : null;

  return (
    <div className="text-center">
      <h1 className="sr-only">PomoZen - Pomodoro Timer</h1>
      {caption && (
        <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.18em] text-white/85 mb-1">
          {caption}
        </p>
      )}
      <div
        className="timer-readout text-[clamp(4rem,18vw,8rem)] leading-none font-bold text-white mb-[13px] sm:mb-[20px] md:mb-[26px] font-mono drop-shadow-lg tabular-nums tracking-tight"
        role="timer"
        aria-live={isRunning ? "off" : "polite"}
        aria-atomic="true"
        aria-label={label}
      >
        {text}
      </div>
    </div>
  );
};
