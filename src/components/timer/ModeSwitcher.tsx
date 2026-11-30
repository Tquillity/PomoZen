import { useTimeStore } from '../../store/useTimeStore';
import { playClick } from '../../services/sound.service';
import { needsGiveUpConfirmation, requestSwitch } from '../../services/focusActions';
import type { TimerMode } from '../../types';
import { TIMER_MODES } from '../../types';
import { cn } from '../../utils/cn';
import { getDuration } from '../../utils/timerDefaults';

interface ModeSwitcherProps {
  onDirtySwitch: (params: { targetMode: TimerMode; currentMode: TimerMode; wasRunning: boolean }) => void;
}

const MODE_TITLES: Record<TimerMode, string> = {
  pomodoro: 'Focus session',
  short: 'Short break',
  long: 'Long break',
  flow: 'Flow: open-ended focus that counts up',
};

export const ModeSwitcher = ({ onDirtySwitch }: ModeSwitcherProps) => {
  const mode = useTimeStore(state => state.mode);
  const setMode = useTimeStore(state => state.setMode);
  const isRunning = useTimeStore(state => state.isRunning);
  const pauseTimer = useTimeStore(state => state.pauseTimer);

  const handleModeChange = (m: TimerMode) => {
    if (m === mode) return;

    playClick();

    // Commitment mode: confirm before giving up a focus session.
    if (needsGiveUpConfirmation()) {
      requestSwitch(m);
      return;
    }

    // Read timeLeft on demand so this component doesn't re-render every tick.
    const { timeLeft, countUpSeconds, overflowStartedAt } = useTimeStore.getState();
    const hasElapsed =
      mode === 'flow' ? countUpSeconds > 0 : timeLeft < getDuration(mode);
    const isDirtySwitch = (hasElapsed || isRunning) && overflowStartedAt === null;

    if (!isDirtySwitch) {
      setMode(m);
      return;
    }

    pauseTimer();
    onDirtySwitch({ targetMode: m, currentMode: mode, wasRunning: isRunning });
  };

  return (
    <div className="relative z-40 flex w-full max-w-md gap-1 sm:gap-2 mb-[14px] sm:mb-[22px] md:mb-[29px] bg-black/20 p-1 rounded-full pointer-events-auto">
      {TIMER_MODES.map((m) => (
        <button
          key={m}
          onClick={() => handleModeChange(m)}
          aria-pressed={mode === m}
          title={MODE_TITLES[m]}
          className={cn(
            "flex-1 px-2 sm:px-3 md:px-4 py-2 rounded-full capitalize text-[11px] sm:text-sm font-bold transition-all cursor-pointer",
            mode === m ? "bg-black/20 text-white shadow-sm" : "text-white/85 hover:text-white hover:bg-black/10"
          )}
        >
          {m}
        </button>
      ))}
    </div>
  );
};
