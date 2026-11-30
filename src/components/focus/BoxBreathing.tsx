import { useState } from 'react';
import { BOX_BREATHING_STEPS } from '../../utils/breakCoaching';

interface BoxBreathingProps {
  onClose: () => void;
}

/**
 * One minute of box breathing (4 rounds of 4 s in, hold, out, hold).
 * CSS-only animation; under prefers-reduced-motion it is a static guide.
 * Screen readers get the full instructions as text, not a ticking countdown.
 */
export const BoxBreathing = ({ onClose }: BoxBreathingProps) => {
  const [isDone, setIsDone] = useState(false);

  return (
    <div className="mt-3 flex flex-col items-center gap-3 rounded-2xl bg-black/20 p-4">
      <p className="sr-only">
        Box breathing for about one minute: breathe in for 4 seconds, hold for 4, breathe out for 4,
        hold for 4. Repeat four times at your own pace.
      </p>

      <div className="relative flex h-32 w-32 items-center justify-center" aria-hidden="true">
        <div className="absolute inset-0 rounded-3xl border-2 border-white/30" />
        <div
          className="breathe-orb h-24 w-24 rounded-full bg-white/25"
          onAnimationEnd={() => setIsDone(true)}
        />
        {!isDone && (
          <div className="absolute inset-0 flex items-center justify-center motion-reduce:hidden">
            {BOX_BREATHING_STEPS.map((step, index) => (
              <span
                key={index}
                className={`breathe-cue breathe-cue-${index + 1} absolute text-sm font-semibold text-white`}
              >
                {step}
              </span>
            ))}
          </div>
        )}
      </div>

      <ol className="hidden motion-reduce:block text-sm text-white/90 list-decimal pl-5" aria-hidden="true">
        <li>Breathe in for 4 seconds</li>
        <li>Hold for 4 seconds</li>
        <li>Breathe out for 4 seconds</li>
        <li>Hold for 4 seconds, then repeat 4 times</li>
      </ol>

      <p role="status" className="text-sm text-white/90 min-h-5">
        {isDone ? 'Nicely done. Enjoy the rest of your break.' : ''}
      </p>

      <button
        type="button"
        onClick={onClose}
        className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
      >
        {isDone ? 'Close' : 'Stop breathing exercise'}
      </button>
    </div>
  );
};
