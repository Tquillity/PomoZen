import { useBreathSession } from '../../hooks/useBreathSession';
import { useSettingsStore } from '../../store/useSettingsStore';
import { clipSecondsFor } from '../../utils/breathClips';
import {
  BREATH_PACES,
  clipsForPattern,
  DEFAULT_BREATH_PACE,
  formatBreathLength,
  routineAsPattern,
  planSession,
} from '../../utils/breathPatterns';
import type { GuidedRoutine } from '../../utils/guidedRoutines';
import { SegmentedRadioGroup } from '../common/SegmentedRadioGroup';
import { GuidedSessionView } from './GuidedSessionView';
import { guidedLabelClass, guidedPrimaryButtonClass, guidedSecondaryButtonClass } from './guidedStyles';
import { VoiceFields } from './VoiceFields';

interface GuidedRoutinePlayerProps {
  routine: GuidedRoutine;
  onClose: () => void;
}

/** Voice-guided exercise, stretch, eye-care or mindfulness routine with a pace choice. */
export const GuidedRoutinePlayer = ({ routine, onClose }: GuidedRoutinePlayerProps) => {
  const pace = useSettingsStore((state) => state.routinePace[routine.id] ?? DEFAULT_BREATH_PACE);
  const setRoutinePace = useSettingsStore((state) => state.setRoutinePace);
  const voice = useSettingsStore((state) => (state.breathVoiceEnabled ? state.breathVoice : null));
  const pattern = routineAsPattern(routine);
  const planned = planSession(pattern, 1, pace, clipSecondsFor(voice, clipsForPattern(pattern)));
  const session = useBreathSession(() => ({
    pattern,
    minutes: 1,
    pace: useSettingsStore.getState().routinePace[routine.id] ?? DEFAULT_BREATH_PACE,
  }));

  if (session.status === 'idle') {
    return (
      <div className="mt-3 flex flex-col gap-3 rounded-2xl bg-black/20 p-4">
        <div>
          <SegmentedRadioGroup
            legend="Pace"
            legendClassName={guidedLabelClass}
            options={BREATH_PACES}
            value={pace}
            onChange={(next) => setRoutinePace(routine.id, next)}
          />
          <p className="mt-1 text-xs text-white/70">
            {routine.paceHint}. About {formatBreathLength(planned.totalSeconds)} in total.
          </p>
        </div>

        <VoiceFields />

        <div className="flex gap-2">
          <button type="button" onClick={session.start} className={guidedPrimaryButtonClass}>
            Start guided session
          </button>
          <button type="button" onClick={onClose} className={guidedSecondaryButtonClass}>
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <GuidedSessionView
      session={session}
      description={`${pattern.instructions} About ${formatBreathLength(planned.totalSeconds)}.`}
      showRounds={false}
      stopLabel="Stop guided session"
      onClose={onClose}
    />
  );
};
