import { useState } from 'react';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useTimeStore } from '../../store/useTimeStore';
import { getBreakCategoryInfo, getBreakIdea } from '../../utils/breakIdeas';
import { BreakCategoryPicker } from './BreakCategoryPicker';
import { hasBreathClips } from '../../utils/breathClips';
import { clipsForPattern, routineAsPattern } from '../../utils/breathPatterns';
import { getGuidedRoutine } from '../../utils/guidedRoutines';
import { BreakIdeaIcon } from './BreakIdeaIcon';
import { GuidedBreathing } from './GuidedBreathing';
import { GuidedRoutinePlayer } from './GuidedRoutinePlayer';

interface BreakCoachCardProps {
  pomodorosCompleted: number;
  isLongBreak: boolean;
}

const BreakCoachCard = ({ pomodorosCompleted, isLongBreak }: BreakCoachCardProps) => {
  const category = useSettingsStore((state) => state.breakIdeaCategory);
  const setCategory = useSettingsStore((state) => state.setBreakIdeaCategory);
  const setBreathPattern = useSettingsStore((state) => state.setBreathPattern);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isBreathing, setIsBreathing] = useState(false);
  const [isGuiding, setIsGuiding] = useState(false);
  const [shuffle, setShuffle] = useState(0);
  const idea = getBreakIdea(category, pomodorosCompleted + shuffle, isLongBreak);
  const ideaCategory = getBreakCategoryInfo(idea.category);
  const breathVoice = useSettingsStore((state) => state.breathVoice);
  const guidedRoutine = getGuidedRoutine(idea.id);
  // Only offer a routine once its recorded voice is bundled.
  const routine =
    guidedRoutine && hasBreathClips(breathVoice, clipsForPattern(routineAsPattern(guidedRoutine)))
      ? guidedRoutine
      : undefined;

  // The breathing guide belongs to breathing ideas only; other ideas offer
  // their own guided routine (or just the idea) instead.
  const isBreathIdea = idea.guided !== undefined || idea.category === 'breathwork';

  if (isDismissed) return null;

  return (
    <section
      aria-label="Break suggestion"
      className="app-surface w-full max-w-md rounded-[24px] p-4 backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <p className="app-eyebrow">Break idea</p>
          <BreakCategoryPicker
            value={category}
            onChange={(next) => {
              setCategory(next);
              setShuffle(0);
              setIsGuiding(false);
              setIsBreathing(false);
            }}
          />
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

      <div className="mt-3 flex items-start gap-3" aria-live="polite">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white"
          title={ideaCategory.label}
        >
          <BreakIdeaIcon idea={idea} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <h2 className="text-base font-bold text-white">{idea.title}</h2>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-semibold text-white">{idea.dose}</span>
          </div>
          {category === 'random' && <p className="sr-only">Category: {ideaCategory.label}</p>}
          <p className="app-body-copy mt-1 text-sm">{idea.body}</p>
          {idea.cues.length > 0 && !isBreathing && !isGuiding && (
            <details className="group mt-2">
              <summary className="cursor-pointer text-xs font-semibold text-white/90 hover:text-white">
                {idea.category === 'calisthenics' || idea.category === 'mobility' ? 'Form tips' : 'How to'}
              </summary>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-white/90">
                {idea.cues.map((cue) => (
                  <li key={cue}>{cue}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>

      {isBreathing ? (
        <GuidedBreathing onClose={() => setIsBreathing(false)} />
      ) : isGuiding && routine ? (
        <GuidedRoutinePlayer routine={routine} onClose={() => setIsGuiding(false)} />
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {routine && (
            <button
              type="button"
              onClick={() => setIsGuiding(true)}
              className="rounded-lg bg-white/25 px-3 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-white/35 cursor-pointer"
            >
              Guide me
            </button>
          )}
          {isBreathIdea && (
            <button
              type="button"
              onClick={() => {
                if (idea.guided) setBreathPattern(idea.guided);
                setIsBreathing(true);
              }}
              className="rounded-lg bg-white/25 px-3 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-white/35 cursor-pointer"
            >
              Start guided breathing
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShuffle((n) => n + 1);
              setIsGuiding(false);
            }}
            className="rounded-lg bg-white/10 px-3 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            Another idea
          </button>
        </div>
      )}
    </section>
  );
};

/** Prompt at the start of each break (setting: break coaching). */
export const BreakCoach = () => {
  const enabled = useSettingsStore((state) => state.breakCoachingEnabled);
  const mode = useTimeStore((state) => state.mode);
  const pomodorosCompleted = useTimeStore((state) => state.pomodorosCompleted);

  if (!enabled || (mode !== 'short' && mode !== 'long')) return null;

  // Keyed per break so a dismissed card comes back for the next break.
  return (
    <BreakCoachCard
      key={`${mode}-${pomodorosCompleted}`}
      pomodorosCompleted={pomodorosCompleted}
      isLongBreak={mode === 'long'}
    />
  );
};
