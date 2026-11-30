import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';

import { cn } from '../../utils/cn';

interface DesktopSettingsView {
  closeToTray: boolean;
  autostart: boolean;
  trayAvailable: boolean;
}

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

const ToggleRow = ({ id, label, description, checked, disabled, onToggle }: ToggleRowProps) => (
  <div className="flex justify-between items-center gap-4 rounded-xl bg-black/20 px-3 py-2.5">
    <div className="flex flex-col">
      <label htmlFor={id} className="font-medium text-white">{label}</label>
      <span id={`${id}-desc`} className="text-xs text-white/60">{description}</span>
    </div>
    <button
      id={id}
      type="button"
      onClick={onToggle}
      disabled={disabled}
      className={cn(
        'w-12 h-6 shrink-0 rounded-full transition-colors relative cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
        checked ? 'bg-green-500' : 'bg-gray-300'
      )}
      aria-pressed={checked}
      aria-describedby={`${id}-desc`}
    >
      <div className={cn('w-4 h-4 bg-white rounded-full absolute top-1 transition-transform', checked ? 'left-7' : 'left-1')} />
    </button>
  </div>
);

/** Desktop-app-only preferences (tray, autostart). Rendered only in the Tauri build. */
export const DesktopSettings = () => {
  const [settings, setSettings] = useState<DesktopSettingsView | null>(null);

  useEffect(() => {
    invoke<DesktopSettingsView>('get_desktop_settings').then(setSettings).catch(() => {});
  }, []);

  if (!settings) return null;

  const toggleCloseToTray = () => {
    const closeToTray = !settings.closeToTray;
    setSettings({ ...settings, closeToTray });
    invoke('set_close_to_tray', { enabled: closeToTray }).catch(() => {
      setSettings((s) => (s ? { ...s, closeToTray: !closeToTray } : s));
    });
  };

  const toggleAutostart = () => {
    const autostart = !settings.autostart;
    setSettings({ ...settings, autostart });
    invoke('set_autostart', { enabled: autostart }).catch(() => {
      setSettings((s) => (s ? { ...s, autostart: !autostart } : s));
    });
  };

  return (
    <div className="app-modal-section app-subsurface rounded-[24px] p-4 sm:p-5">
      <h3 className="app-modal-section-title">Desktop</h3>
      <ToggleRow
        id="toggle-close-to-tray"
        label="Keep running in tray"
        description={
          settings.trayAvailable
            ? 'Closing the window hides it; quit from the tray icon.'
            : 'No system tray found, so closing the window quits.'
        }
        checked={settings.closeToTray}
        disabled={!settings.trayAvailable}
        onToggle={toggleCloseToTray}
      />
      <ToggleRow
        id="toggle-autostart"
        label="Start at login"
        description="Opens PomoZen minimized in the tray when you sign in."
        checked={settings.autostart}
        onToggle={toggleAutostart}
      />
      <button
        type="button"
        onClick={() => void invoke('desktop_action', { action: 'window:mini' }).catch(() => {})}
        className="w-full bg-white/10 hover:bg-white/20 text-white text-xs py-2.5 rounded-xl transition-colors"
      >
        Open / close mini timer
      </button>
      <p className="text-xs text-white/60">
        Shortcuts: <kbd className="font-mono">Ctrl+Alt+P</kbd> start/pause, <kbd className="font-mono">Ctrl+Alt+O</kbd> show/hide.
        On Wayland, bind a system shortcut to <code className="font-mono">pomozen --toggle</code>.
      </p>
    </div>
  );
};
