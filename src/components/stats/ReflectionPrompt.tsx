import { useEffect, useRef, useState } from 'react';
import { useSessionStore } from '../../store/useSessionStore';
import type { SessionRating } from '../../types';

/** How long the card stays before it dismisses itself (paused while in use). */
export const REFLECTION_AUTO_DISMISS_MS = 20_000;

const RATINGS: Array<{ value: SessionRating; label: string }> = [
  { value: 'focused', label: 'Focused' },
  { value: 'so-so', label: 'So-so' },
  { value: 'distracted', label: 'Distracted' },
];

/**
 * Small, non-blocking card shown after a focus session completes. It never
 * pauses or delays the timer: the session is already logged and any
 * auto-started break keeps running. Auto-dismisses unless the user is
 * interacting with it (WCAG 2.2.1: timing is paused on hover/focus).
 */
const ReflectionCard = ({ sessionId }: { sessionId: string }) => {
  const rateSession = useSessionStore((state) => state.rateSession);
  const updateSession = useSessionStore((state) => state.updateSession);
  const dismissReflection = useSessionStore((state) => state.dismissReflection);
  const [rating, setRating] = useState<SessionRating | null>(null);
  const [note, setNote] = useState('');
  const [isEngaged, setIsEngaged] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isEngaged) return;
    const timeoutId = window.setTimeout(dismissReflection, REFLECTION_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timeoutId);
  }, [isEngaged, dismissReflection]);

  const handleRate = (value: SessionRating) => {
    setRating(value);
    // Saved right away; the card stays open for an optional note.
    updateSession(sessionId, { rating: value });
  };

  const handleBlur = (e: React.FocusEvent) => {
    if (!containerRef.current?.contains(e.relatedTarget as Node | null)) setIsEngaged(false);
  };

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label="Session reflection"
      onMouseEnter={() => setIsEngaged(true)}
      onMouseLeave={() => {
        // Keep the card while the user is typing a note in it.
        if (!containerRef.current?.contains(document.activeElement)) setIsEngaged(false);
      }}
      onFocus={() => setIsEngaged(true)}
      onBlur={handleBlur}
      onKeyDown={(e) => {
        if (e.key === 'Escape') dismissReflection();
      }}
      className="app-surface fixed bottom-28 right-3 z-40 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl p-4 text-white backdrop-blur-md sm:bottom-24 sm:right-4 transition-opacity motion-reduce:transition-none"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold" aria-live="polite">
          Focus session done. How did it go?
        </p>
        <button
          type="button"
          onClick={dismissReflection}
          className="text-white/80 hover:text-white rounded-full p-1 hover:bg-white/10"
          aria-label="Dismiss reflection"
        >
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="h-4 w-4" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Rate your focus">
        {RATINGS.map((r) => (
          <button
            key={r.value}
            type="button"
            aria-pressed={rating === r.value}
            onClick={() => handleRate(r.value)}
            className={
              rating === r.value
                ? 'rounded-xl bg-white px-2 py-2 text-xs font-semibold text-black'
                : 'rounded-xl bg-white/15 px-2 py-2 text-xs font-medium hover:bg-white/25'
            }
          >
            {r.label}
          </button>
        ))}
      </div>
      {rating !== null && (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            rateSession(sessionId, rating, note);
            dismissReflection();
          }}
        >
          <label htmlFor="reflection-note" className="sr-only">Optional note</label>
          <input
            id="reflection-note"
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add a note (optional)"
            className="min-w-0 flex-1 rounded-xl border border-(--surface-border) bg-black/20 px-3 py-2 text-xs text-white placeholder-white/60 focus:outline-none"
          />
          <button type="submit" className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-(--button-light-hover)">
            Save
          </button>
        </form>
      )}
    </div>
  );
};

export const ReflectionPrompt = () => {
  const pendingId = useSessionStore((state) => state.pendingReflectionId);
  if (!pendingId) return null;
  return <ReflectionCard key={pendingId} sessionId={pendingId} />;
};
