import { useSettingsStore } from '../../store/useSettingsStore';
import { SettingToggle } from './SettingToggle';

/** Web only: the monthly "Back up your data" reminder switch. */
export const BackupReminderSetting = () => {
  const enabled = useSettingsStore((state) => state.backupReminderEnabled);
  const toggle = useSettingsStore((state) => state.toggleBackupReminder);
  return (
    <SettingToggle
      id="toggle-backup-reminder"
      label="Monthly backup reminder"
      description="Browser storage can be cleared. A gentle monthly nudge to export a backup file."
      checked={enabled}
      onToggle={toggle}
    />
  );
};
