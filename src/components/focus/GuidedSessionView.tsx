import type { BreathSessionState } from '../../hooks/useBreathSession';

interface GuidedSessionViewProps {
  session: BreathSessionState;
  /** Read once by screen readers when the session starts. */
  description: string;
  /** Show "Round x of y" (breathing loops). */
  showRounds: boolean;
  stopLabel: string;
  onClose: () => void;
}

const RING_RADIUS = 68;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const buttonClass =
  'rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer';

/**
 * The running view of a guided session. The circle grows and shrinks over
 * each step; timed steps (holds, stretches, pauses) also get a ring that
 * empties over the step. Both start on the same event as the voice cue.
 * Under prefers-reduced-motion the circle changes size without animating
 * and the ring is hidden.
 */
export const GuidedSessionView = ({ session, description, showRounds, stopLabel, onClose }: GuidedSessionViewProps) => {
  const phase = session.event?.kind === 'phase' ? session.event.phase : undefined;
  const phaseSeconds = phase?.seconds ?? 1;
  // If the cue arrived late (a busy main thread), catch up instead of lagging behind the voice.
  const late = Math.min(session.lateSeconds, phaseSeconds * 0.9);
  const cue =
    session.status === 'preparing'
      ? 'Getting ready…'
      : session.event?.kind === 'phase'
        ? session.event.text
        : session.event?.kind === 'outro' || session.status === 'done'
          ? 'Well done'
          : 'Listen in';

  return (
    <div className="mt-3 flex flex-col items-center gap-3 rounded-2xl bg-black/20 p-4">
      <p className="sr-only">{description}</p>

      <div className="relative flex h-36 w-36 items-center justify-center" aria-hidden="true">
        <svg viewBox="0 0 144 144" className="absolute inset-0 h-full w-full -rotate-90">
          <circle cx="72" cy="72" r={RING_RADIUS} fill="none" stroke="currentColor" strokeWidth="2" className="text-white/25" />
          {phase?.timer && session.status === 'running' && (
            <circle
              // Remount per step so the ring restarts in sync with the cue.
              key={session.event?.at}
              cx="72"
              cy="72"
              r={RING_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={RING_LENGTH}
              className="guided-ring text-white/80 motion-reduce:hidden"
              style={{ animationDuration: `${phaseSeconds}s`, animationDelay: `${-late}s` }}
            />
          )}
        </svg>
        <div
          className="h-28 w-28 rounded-full bg-white/25 motion-reduce:transition-none"
          style={{
            transform: `scale(${session.orbScale})`,
            transitionProperty: 'transform',
            transitionDuration: `${phaseSeconds - late}s`,
            // Fast start, gentle landing: the size tracks the breath without stalling at the ends.
            transitionTimingFunction: 'cubic-bezier(0.25, 0.4, 0.4, 1)',
          }}
        />
        <span className="absolute px-3 text-center text-sm font-semibold text-white">{cue}</span>
      </div>

      {showRounds && session.event?.round && session.status === 'running' && (
        <p className="text-xs text-white/75" aria-hidden="true">
          Round {session.event.round} of {session.schedule?.rounds ?? 1}
        </p>
      )}

      <p role="status" className="min-h-5 text-sm text-white/90">
        {session.status === 'done' ? 'Nicely done. Enjoy the rest of your break.' : ''}
      </p>

      <div className="flex gap-2">
        {session.status === 'done' ? (
          <>
            <button type="button" onClick={session.start} className={buttonClass}>
              Again
            </button>
            <button type="button" onClick={onClose} className={buttonClass}>
              Close
            </button>
          </>
        ) : (
          <button type="button" onClick={session.stop} className={buttonClass}>
            {stopLabel}
          </button>
        )}
      </div>
    </div>
  );
};
