import { useState } from 'react';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useTimeStore } from '../../store/useTimeStore';
import { getBreakPrompt } from '../../utils/breakCoaching';
import { BoxBreathing } from './BoxBreathing';

interface BreakCoachCardProps {
  pomodorosCompleted: number;
}

const BreakCoachCard = ({ pomodorosCompleted }: BreakCoachCardProps) => {
  const [isDismissed, setIsDismissed] = useState(false);
  const [isBreathing, setIsBreathing] = useState(false);
  const prompt = getBreakPrompt(pomodorosCompleted);

  if (isDismissed) return null;

  return (
    <section
      aria-label="Break suggestion"
      className="app-surface w-full max-w-md rounded-[24px] p-4 backdrop-blur-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="app-eyebrow">Break idea</p>
          <h2 className="mt-1 text-base font-bold text-white">{prompt.title}</h2>
          <p className="app-body-copy mt-1 text-sm">{prompt.body}</p>
        </div>
        <button
          type="button"
          onClick={() => setIsDismissed(true)}
          className="shrink-0 rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
          aria-label="Dismiss break suggestion"
          title="Dismiss"
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="h-4 w-4" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {isBreathing ? (
        <BoxBreathing onClose={() => setIsBreathing(false)} />
      ) : (
        <button
          type="button"
          onClick={() => setIsBreathing(true)}
          className="mt-3 rounded-lg bg-white/15 px-3 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-white/25 cursor-pointer"
        >
          Breathe with me (1 min)
        </button>
      )}
    </section>
  );
};

/** Gentle prompt at the start of each break (setting: break coaching). */
export const BreakCoach = () => {
  const enabled = useSettingsStore((state) => state.breakCoachingEnabled);
  const mode = useTimeStore((state) => state.mode);
  const pomodorosCompleted = useTimeStore((state) => state.pomodorosCompleted);

  if (!enabled || (mode !== 'short' && mode !== 'long')) return null;

  // Keyed per break so a dismissed card comes back for the next break.
  return <BreakCoachCard key={`${mode}-${pomodorosCompleted}`} pomodorosCompleted={pomodorosCompleted} />;
};
