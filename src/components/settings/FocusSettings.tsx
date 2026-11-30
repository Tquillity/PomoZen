import { useShallow } from 'zustand/react/shallow';
import { useSettingsStore } from '../../store/useSettingsStore';
import { SettingToggle } from './SettingToggle';

/** Settings for overflow, commitment mode, break coaching and ticking. */
export const FocusSettings = () => {
  const s = useSettingsStore(useShallow((state) => ({
    overflowEnabled: state.overflowEnabled,
    commitmentMode: state.commitmentMode,
    breakCoachingEnabled: state.breakCoachingEnabled,
    tickingEnabled: state.tickingEnabled,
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
        description="A gentle suggestion (stretch, water, eyes, breathing) when a break starts."
        checked={s.breakCoachingEnabled}
        onToggle={s.toggleBreakCoaching}
      />
      <SettingToggle
        id="toggle-ticking"
        label="Soft ticking during focus"
        checked={s.tickingEnabled}
        onToggle={s.toggleTicking}
      />
    </div>
  );
};
