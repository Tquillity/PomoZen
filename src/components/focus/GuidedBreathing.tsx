import { useShallow } from 'zustand/react/shallow';
import { useBreathSession } from '../../hooks/useBreathSession';
import { ZEN_TRACK_LABELS } from '../../services/sound.service';
import { useSettingsStore, ZEN_TRACKS } from '../../store/useSettingsStore';
import type { BreathBackground } from '../../store/useSettingsStore';
import {
  BREATH_MINUTE_OPTIONS,
  BREATH_PACES,
  BREATH_PATTERNS,
  BREATH_VOICES,
  buildBreathSchedule,
  DEFAULT_BREATH_PACE,
  describeRound,
  formatBreathLength,
  getBreathPattern,
  withPace,
} from '../../utils/breathPatterns';
import type { BreathPatternId, BreathVoice } from '../../utils/breathPatterns';

interface GuidedBreathingProps {
  onClose: () => void;
}

const BACKGROUND_OPTIONS: { id: BreathBackground; label: string }[] = [
  { id: 'pad', label: 'Breath pad (follows you)' },
  ...ZEN_TRACKS.map((track) => ({ id: track as BreathBackground, label: ZEN_TRACK_LABELS[track] })),
  { id: 'none', label: 'Silence' },
];

const selectClass =
  'w-full rounded-lg border border-[var(--surface-border)] bg-[var(--surface-panel)] px-2.5 py-1.5 text-sm text-white cursor-pointer';
const labelClass = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-white/75';

/**
 * Guided breathing with a voice for 1-5 minutes. The orb grows on inhales and
 * shrinks on exhales; under prefers-reduced-motion it stays still and the
 * written cue carries the guidance. Screen readers get the instructions once
 * instead of a ticking announcement every few seconds.
 */
export const GuidedBreathing = ({ onClose }: GuidedBreathingProps) => {
  const s = useSettingsStore(
    useShallow((state) => ({
      breathPattern: state.breathPattern,
      breathMinutes: state.breathMinutes,
      breathVoiceEnabled: state.breathVoiceEnabled,
      breathVoice: state.breathVoice,
      breathBackground: state.breathBackground,
      breathPace: state.breathPace,
      setBreathPace: state.setBreathPace,
      setBreathPattern: state.setBreathPattern,
      setBreathMinutes: state.setBreathMinutes,
      toggleBreathVoice: state.toggleBreathVoice,
      setBreathVoice: state.setBreathVoice,
      setBreathBackground: state.setBreathBackground,
    }))
  );
  const session = useBreathSession();
  const pace = s.breathPace[s.breathPattern] ?? DEFAULT_BREATH_PACE;
  const pattern = getBreathPattern(s.breathPattern);
  const paced = withPace(pattern, pace);
  const planned = buildBreathSchedule(paced, s.breathMinutes);
  const voiceValue = s.breathVoiceEnabled ? s.breathVoice : 'off';

  if (session.status === 'idle') {
    return (
      <div className="mt-3 flex flex-col gap-3 rounded-2xl bg-black/20 p-4">
        <div>
          <label htmlFor="breath-pattern" className={labelClass}>
            Technique
          </label>
          <select
            id="breath-pattern"
            value={s.breathPattern}
            onChange={(e) => s.setBreathPattern(e.target.value as BreathPatternId)}
            className={selectClass}
          >
            {BREATH_PATTERNS.map((p) => (
              <option key={p.id} value={p.id} className="bg-[var(--surface-menu)]">
                {p.name}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-white/80">{pattern.summary}</p>
        </div>

        <fieldset>
          <legend className={labelClass}>Length</legend>
          <div className="app-segmented flex gap-1" role="radiogroup" aria-label="Length in minutes">
            {BREATH_MINUTE_OPTIONS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                role="radio"
                aria-checked={s.breathMinutes === minutes}
                onClick={() => s.setBreathMinutes(minutes)}
                className={`flex-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-white cursor-pointer ${
                  s.breathMinutes === minutes ? 'bg-white/30' : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                {minutes} min
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-white/70">
            {planned.rounds} rounds, about {formatBreathLength(planned.totalSeconds)}
          </p>
        </fieldset>

        <fieldset>
          <legend className={labelClass}>Pace</legend>
          <div className="app-segmented flex gap-1" role="radiogroup" aria-label={`Pace for ${pattern.name}`}>
            {BREATH_PACES.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={pace === option.value}
                onClick={() => s.setBreathPace(s.breathPattern, option.value)}
                className={`flex-1 rounded-lg px-1 py-1.5 text-xs font-semibold text-white cursor-pointer ${
                  pace === option.value ? 'bg-white/30' : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-white/70">One round: {describeRound(paced)}</p>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="breath-voice" className={labelClass}>
              Voice
            </label>
            <select
              id="breath-voice"
              value={voiceValue}
              onChange={(e) => {
                const next = e.target.value;
                if (next === 'off') {
                  if (s.breathVoiceEnabled) s.toggleBreathVoice();
                  return;
                }
                if (!s.breathVoiceEnabled) s.toggleBreathVoice();
                s.setBreathVoice(next as BreathVoice);
              }}
              className={selectClass}
            >
              {BREATH_VOICES.map((v) => (
                <option key={v.id} value={v.id} className="bg-[var(--surface-menu)]">
                  {v.label}
                </option>
              ))}
              <option value="off" className="bg-[var(--surface-menu)]">
                No voice
              </option>
            </select>
          </div>
          <div>
            <label htmlFor="breath-background" className={labelClass}>
              Background
            </label>
            <select
              id="breath-background"
              value={s.breathBackground}
              onChange={(e) => s.setBreathBackground(e.target.value as BreathBackground)}
              className={selectClass}
            >
              {BACKGROUND_OPTIONS.map((o) => (
                <option key={o.id} value={o.id} className="bg-[var(--surface-menu)]">
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={session.start}
            className="flex-1 rounded-lg bg-white/25 px-3 py-2 text-sm font-bold text-white hover:bg-white/35 cursor-pointer"
          >
            Start {pattern.name.toLowerCase()}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  const phaseSeconds = session.event?.phase?.seconds ?? 1;
  const cue =
    session.status === 'preparing'
      ? 'Getting ready…'
      : session.event?.kind === 'phase'
        ? session.event.text
        : session.event?.kind === 'outro' || session.status === 'done'
          ? 'Well done'
          : 'Settle in';
  const rounds = session.schedule?.rounds ?? planned.rounds;

  return (
    <div className="mt-3 flex flex-col items-center gap-3 rounded-2xl bg-black/20 p-4">
      <p className="sr-only">
        {pattern.name} for about {formatBreathLength(planned.totalSeconds)}. {pattern.instructions}
      </p>

      <div className="relative flex h-36 w-36 items-center justify-center" aria-hidden="true">
        <div className="absolute inset-0 rounded-full border-2 border-white/25" />
        <div
          className="h-28 w-28 rounded-full bg-white/25 ease-in-out motion-reduce:transition-none"
          style={{
            transform: `scale(${session.orbScale})`,
            transitionProperty: 'transform',
            transitionDuration: `${phaseSeconds}s`,
          }}
        />
        <span className="absolute px-2 text-center text-sm font-semibold text-white">{cue}</span>
      </div>

      {session.event?.round && session.status === 'running' && (
        <p className="text-xs text-white/75" aria-hidden="true">
          Round {session.event.round} of {rounds}
        </p>
      )}

      <p role="status" className="min-h-5 text-sm text-white/90">
        {session.status === 'done' ? 'Nicely done. Enjoy the rest of your break.' : ''}
      </p>

      <div className="flex gap-2">
        {session.status === 'done' ? (
          <>
            <button
              type="button"
              onClick={session.start}
              className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
            >
              Again
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
            >
              Close
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={session.stop}
            className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
          >
            Stop breathing exercise
          </button>
        )}
      </div>
    </div>
  );
};
