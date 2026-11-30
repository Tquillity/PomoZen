import { useShallow } from 'zustand/react/shallow';
import { useSettingsStore } from '../../store/useSettingsStore';
import { BREAK_CATEGORIES } from '../../utils/breakIdeas';
import type { BreakCategory } from '../../utils/breakIdeas';
import { BREATH_VOICES } from '../../utils/breathPatterns';
import type { BreathVoice } from '../../utils/breathPatterns';
import { SettingToggle } from './SettingToggle';

const selectClass =
  'border border-white/20 bg-black/20 text-white rounded-xl px-3 py-2 focus:ring-2 focus:ring-white/50 focus:outline-none';

/** Settings for overflow, commitment mode, break coaching and ticking. */
export const FocusSettings = () => {
  const s = useSettingsStore(useShallow((state) => ({
    overflowEnabled: state.overflowEnabled,
    commitmentMode: state.commitmentMode,
    breakCoachingEnabled: state.breakCoachingEnabled,
    tickingEnabled: state.tickingEnabled,
    breakIdeaCategory: state.breakIdeaCategory,
    breathVoiceEnabled: state.breathVoiceEnabled,
    breathVoice: state.breathVoice,
    setBreakIdeaCategory: state.setBreakIdeaCategory,
    toggleBreathVoice: state.toggleBreathVoice,
    setBreathVoice: state.setBreathVoice,
    toggleOverflow: state.toggleOverflow,
    toggleCommitmentMode: state.toggleCommitmentMode,
    toggleBreakCoaching: state.toggleBreakCoaching,
    toggleTicking: state.toggleTicking,
  })));

  return (
    <div className="app-modal-section app-subsurface rounded-[24px] p-4 sm:p-5">
      <h3 className="app-modal-section-title">Focus</h3>
      <SettingToggle
        id="toggle-overflow"
        label="Keep counting after the timer ends"
        description="At 00:00 the alarm plays once, then the timer counts up until you press Finish. The extra time is recorded."
        checked={s.overflowEnabled}
        onToggle={s.toggleOverflow}
      />
      <SettingToggle
        id="toggle-commitment"
        label="Commitment mode"
        description="Ask before resetting, skipping or switching away from a focus session."
        checked={s.commitmentMode}
        onToggle={s.toggleCommitmentMode}
      />
      <SettingToggle
        id="toggle-break-coaching"
        label="Break coaching"
        description="A break idea when a break starts: exercises, stretches, guided breathing, mindfulness and more."
        checked={s.breakCoachingEnabled}
        onToggle={s.toggleBreakCoaching}
      />
      {s.breakCoachingEnabled && (
        <>
          <div className="flex justify-between items-center gap-4 rounded-xl bg-black/20 px-3 py-2.5">
            <label htmlFor="break-idea-category" className="font-medium text-white">
              Break ideas
            </label>
            <select
              id="break-idea-category"
              value={s.breakIdeaCategory}
              onChange={(e) => s.setBreakIdeaCategory(e.target.value as BreakCategory)}
              className={selectClass}
            >
              {BREAK_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id} className="bg-(--surface-menu) text-white">
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-between items-center gap-4 rounded-xl bg-black/20 px-3 py-2.5">
            <label htmlFor="breath-voice-setting" className="font-medium text-white">
              Breathing guide voice
            </label>
            <select
              id="breath-voice-setting"
              value={s.breathVoiceEnabled ? s.breathVoice : 'off'}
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
                <option key={v.id} value={v.id} className="bg-(--surface-menu) text-white">
                  {v.label}
                </option>
              ))}
              <option value="off" className="bg-(--surface-menu) text-white">
                No voice
              </option>
            </select>
          </div>
        </>
      )}
      <SettingToggle
        id="toggle-ticking"
        label="Soft ticking during focus"
        checked={s.tickingEnabled}
        onToggle={s.toggleTicking}
      />
    </div>
  );
};
