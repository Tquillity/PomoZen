import { useTimeStore } from '../../store/useTimeStore';
import { playClick } from '../../services/sound.service';
import { requestModeSwitch } from '../../services/command.service';
import type { DirtySwitchHandler } from '../../services/command.service';
import type { TimerMode } from '../../types';
import { cn } from '../../utils/cn';

interface ModeSwitcherProps {
  onDirtySwitch: DirtySwitchHandler;
}

export const ModeSwitcher = ({ onDirtySwitch }: ModeSwitcherProps) => {
  const mode = useTimeStore(state => state.mode);

  const handleModeChange = (m: TimerMode) => {
    if (m === mode) return;
    playClick();
    requestModeSwitch(m, onDirtySwitch);
  };

  return (
    <div className="relative z-40 flex w-full max-w-sm gap-1 sm:gap-2 mb-[14px] sm:mb-[22px] md:mb-[29px] bg-black/20 p-1 rounded-full pointer-events-auto">
      {(['pomodoro', 'short', 'long'] as TimerMode[]).map((m) => (
        <button
          key={m}
          onClick={() => handleModeChange(m)}
          aria-pressed={mode === m}
          title={m === 'pomodoro' ? 'Focus session' : m === 'short' ? 'Short break' : 'Long break'}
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

