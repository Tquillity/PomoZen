import { useId } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ZEN_TRACK_LABELS } from '../../services/sound.service';
import { useSettingsStore, ZEN_TRACKS } from '../../store/useSettingsStore';
import type { BreathBackground } from '../../store/useSettingsStore';
import { BREATH_VOICES } from '../../utils/breathPatterns';
import type { BreathVoice } from '../../utils/breathPatterns';
import { guidedLabelClass, guidedSelectClass } from './guidedStyles';

const BACKGROUND_OPTIONS: { id: BreathBackground; label: string }[] = [
  { id: 'pad', label: 'Breath pad (follows you)' },
  ...ZEN_TRACKS.map((track) => ({ id: track as BreathBackground, label: ZEN_TRACK_LABELS[track] })),
  { id: 'none', label: 'Silence' },
];

/** Voice and background choice, shared by every guided session (saved in settings). */
export const VoiceFields = () => {
  const id = useId();
  const s = useSettingsStore(
    useShallow((state) => ({
      breathVoiceEnabled: state.breathVoiceEnabled,
      breathVoice: state.breathVoice,
      breathBackground: state.breathBackground,
      toggleBreathVoice: state.toggleBreathVoice,
      setBreathVoice: state.setBreathVoice,
      setBreathBackground: state.setBreathBackground,
    }))
  );
  const voiceValue = s.breathVoiceEnabled ? s.breathVoice : 'off';

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label htmlFor={`${id}-voice`} className={guidedLabelClass}>
          Voice
        </label>
        <select
          id={`${id}-voice`}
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
          className={guidedSelectClass}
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
        <label htmlFor={`${id}-background`} className={guidedLabelClass}>
          Background
        </label>
        <select
          id={`${id}-background`}
          value={s.breathBackground}
          onChange={(e) => s.setBreathBackground(e.target.value as BreathBackground)}
          className={guidedSelectClass}
        >
          {BACKGROUND_OPTIONS.map((o) => (
            <option key={o.id} value={o.id} className="bg-[var(--surface-menu)]">
              {o.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
