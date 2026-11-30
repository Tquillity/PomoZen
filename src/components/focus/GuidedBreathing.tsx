import { useShallow } from 'zustand/react/shallow';
import { SegmentedRadioGroup } from '../common/SegmentedRadioGroup';
import { GuidedSessionView } from './GuidedSessionView';
import { guidedLabelClass, guidedSelectClass } from './guidedStyles';
import { VoiceFields } from './VoiceFields';
import { useBreathSession } from '../../hooks/useBreathSession';
import { useSettingsStore } from '../../store/useSettingsStore';
import { clipSecondsFor } from '../../utils/breathClips';
import {
  BREATH_MINUTE_OPTIONS,
  BREATH_PACES,
  BREATH_PATTERNS,
  clipsForPattern,
  DEFAULT_BREATH_PACE,
  describeRound,
  formatBreathLength,
  getBreathPattern,
  planSession,
} from '../../utils/breathPatterns';
import type { BreathPatternId } from '../../utils/breathPatterns';

interface GuidedBreathingProps {
  onClose: () => void;
}


const selectClass = guidedSelectClass;
const labelClass = guidedLabelClass;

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
      breathPace: state.breathPace,
      voice: state.breathVoiceEnabled ? state.breathVoice : null,
      setBreathPace: state.setBreathPace,
      setBreathPattern: state.setBreathPattern,
      setBreathMinutes: state.setBreathMinutes,
    }))
  );
  const session = useBreathSession();
  const pace = s.breathPace[s.breathPattern] ?? DEFAULT_BREATH_PACE;
  const pattern = getBreathPattern(s.breathPattern);
  // The same plan the player builds, so the preview matches what plays.
  const planned = planSession(pattern, s.breathMinutes, pace, clipSecondsFor(s.voice, clipsForPattern(pattern)));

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

        <div>
          <SegmentedRadioGroup
            legend="Length"
            legendClassName={labelClass}
            options={BREATH_MINUTE_OPTIONS.map((minutes) => ({ value: minutes, label: `${minutes} min` }))}
            value={s.breathMinutes}
            onChange={s.setBreathMinutes}
          />
          <p className="mt-1 text-xs text-white/70">
            {planned.rounds} rounds, about {formatBreathLength(planned.totalSeconds)}
          </p>
        </div>

        <div>
          <SegmentedRadioGroup
            legend="Pace"
            legendClassName={labelClass}
            options={BREATH_PACES}
            value={pace}
            onChange={(next) => s.setBreathPace(s.breathPattern, next)}
          />
          <p className="mt-1 text-xs text-white/70">One round: {describeRound(planned.paced)}</p>
        </div>

        <VoiceFields />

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

  return (
    <GuidedSessionView
      session={session}
      description={`${pattern.name} for about ${formatBreathLength(planned.totalSeconds)}. ${pattern.instructions}`}
      showRounds
      stopLabel="Stop breathing exercise"
      onClose={onClose}
    />
  );
};
