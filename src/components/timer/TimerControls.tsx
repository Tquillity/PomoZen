import { useTimeStore } from '../../store/useTimeStore';
import { playClick } from '../../services/sound.service';
import { requestReset } from '../../services/focusActions';
import { useSettingsStore } from '../../store/useSettingsStore';
import { cn } from '../../utils/cn';
import { GiveUpModal } from '../modals/GiveUpModal';

export const TimerControls = () => {
  const isRunning = useTimeStore(state => state.isRunning);
  const startTimer = useTimeStore(state => state.startTimer);
  const pauseTimer = useTimeStore(state => state.pauseTimer);
  const finishOverflow = useTimeStore(state => state.finishOverflow);
  const stopFlow = useTimeStore(state => state.stopFlow);
  const inOverflow = useTimeStore(state => state.overflowStartedAt !== null);
  const isFlow = useTimeStore(state => state.mode === 'flow');
  const hasFlowTime = useTimeStore(state => state.mode === 'flow' && (state.isRunning || state.countUpSeconds > 0));
  const unlockAudio = useSettingsStore(state => state.unlockAudio);
  const isAudioUnlocked = useSettingsStore(state => state.isAudioUnlocked);

  const handleStart = () => {
    if (!isAudioUnlocked) {
      unlockAudio();
    }
    playClick();
    startTimer();
  };

  const handlePause = () => {
    playClick();
    pauseTimer();
  };

  const handleFinish = () => {
    playClick();
    finishOverflow();
  };

  const handleStopFlow = () => {
    playClick();
    stopFlow();
  };

  const handleReset = () => {
    playClick();
    requestReset();
  };

  const primary = inOverflow
    ? { label: 'Finish', aria: 'Finish session and take a break', onClick: handleFinish }
    : isRunning
      ? { label: 'Pause', aria: 'Pause timer', onClick: handlePause }
      : { label: 'Start', aria: 'Start timer', onClick: handleStart };

  return (
    <div className="flex w-full max-w-sm items-center justify-center gap-2 sm:max-w-md sm:gap-4 mb-[10px] sm:mb-[13px] md:mb-[20px] z-10">
      <button
          onClick={primary.onClick}
          className={cn(
            "w-full max-w-60 px-4 sm:px-6 md:px-8 py-3 sm:py-4 text-base sm:text-xl md:text-2xl font-bold rounded-lg shadow-xl cursor-pointer transition-transform active:scale-95 uppercase",
            "bg-white text-(--theme-primary) hover:bg-(--button-light-hover)"
          )}
          aria-label={primary.aria}
          title={primary.aria}
      >
          {primary.label}
      </button>

      {isFlow && hasFlowTime && (
        <button
          onClick={handleStopFlow}
          className="px-3 sm:px-4 py-3 sm:py-4 text-sm sm:text-base font-bold rounded-lg shadow-xl cursor-pointer transition-transform active:scale-95 bg-white/20 text-white hover:bg-white/30 uppercase"
          aria-label="Stop flow session and propose a break"
          title="Stop and take a break"
        >
          Stop
        </button>
      )}

      {!inOverflow && (
        <button
            onClick={handleReset}
            className="w-14 sm:w-auto px-3 sm:px-4 py-3 sm:py-4 text-lg sm:text-xl md:text-2xl font-bold rounded-lg shadow-xl cursor-pointer transition-transform active:scale-95 bg-white/20 text-white hover:bg-white/30"
            aria-label="Reset"
            title="Reset Timer"
        >
            ↺
        </button>
      )}

      <GiveUpModal />
    </div>
  );
};
