import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createBackupSnapshot,
  exportSettingsOnly,
  importBackupText,
  importSettingsOnly,
} from '../services/storage.service';
import { useIntentionStore } from '../store/useIntentionStore';
import { useSessionStore } from '../store/useSessionStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { BackupFileSchema, SettingsFileSchema } from '../utils/persistSchemas';
import { readBackupReminderState } from '../utils/backupReminder';

vi.mock('../services/worker.service', () => ({
  getWorker: vi.fn(() => ({ start: vi.fn(), pause: vi.fn(), reset: vi.fn() })),
  terminateWorker: vi.fn(),
  onWorkerError: vi.fn(),
}));

if (!File.prototype.text) {
  File.prototype.text = function (this: File) {
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(this);
    });
  };
}

const custom = {
  longBreakInterval: 6,
  intentionPromptEnabled: false,
  overflowEnabled: true,
  commitmentMode: true,
  breakCoachingEnabled: false,
  tickingEnabled: true,
  backupReminderEnabled: false,
  breakIdeaCategory: 'calisthenics' as const,
  breathMinutes: 4,
  breathVoice: 'male' as const,
  breathPattern: '478' as const,
  breathBackground: 'forest' as const,
  breathVoiceEnabled: false,
  breathPace: { box: 1.25, '478': 0.75 },
  zenLayers: [
    { track: 'forest' as const, volume: 0.3 },
    { track: 'brown_noise' as const, volume: 0.7 },
  ],
  zenTrack: 'forest' as const,
  zenVolume: 0.3,
};

const defaults = {
  longBreakInterval: 4,
  intentionPromptEnabled: true,
  overflowEnabled: false,
  commitmentMode: false,
  breakCoachingEnabled: true,
  tickingEnabled: false,
  backupReminderEnabled: true,
  breakIdeaCategory: 'random' as const,
  breathMinutes: 1,
  breathVoice: 'female' as const,
  breathPattern: 'box' as const,
  breathBackground: 'pad' as const,
  breathVoiceEnabled: true,
  breathPace: {},
  zenLayers: [{ track: 'rain' as const, volume: 0.5 }],
  zenTrack: 'rain' as const,
  zenVolume: 0.5,
};

const expectCustomSettings = () => {
  const s = useSettingsStore.getState();
  expect(s.longBreakInterval).toBe(6);
  expect(s.intentionPromptEnabled).toBe(false);
  expect(s.overflowEnabled).toBe(true);
  expect(s.commitmentMode).toBe(true);
  expect(s.breakCoachingEnabled).toBe(false);
  expect(s.tickingEnabled).toBe(true);
  expect(s.backupReminderEnabled).toBe(false);
  expect(s.breakIdeaCategory).toBe('calisthenics');
  expect(s.breathMinutes).toBe(4);
  expect(s.breathVoice).toBe('male');
  expect(s.breathPattern).toBe('478');
  expect(s.breathBackground).toBe('forest');
  expect(s.breathVoiceEnabled).toBe(false);
  expect(s.breathPace).toEqual({ box: 1.25, '478': 0.75 });
  expect(s.zenLayers).toEqual(custom.zenLayers);
  expect(s.zenTrack).toBe('forest');
};

describe('export completeness', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    useSettingsStore.setState({ ...custom, presets: [] });
    useIntentionStore.setState({ draft: '', currentIntention: 'Write the intro' });
    useSessionStore.setState({ reflectionPromptEnabled: false });
  });

  it('full backups carry every setting and the intention, and restore them', async () => {
    const snapshot = createBackupSnapshot();
    expect(BackupFileSchema.safeParse(snapshot).success).toBe(true);
    expect(snapshot.settingsStore).toMatchObject({ ...custom });
    expect(snapshot.intentionStore).toEqual({ draft: '', currentIntention: 'Write the intro' });

    useSettingsStore.setState(defaults);
    useIntentionStore.setState({ draft: '', currentIntention: null });

    expect(await importBackupText(JSON.stringify(snapshot))).toBe(true);
    expectCustomSettings();
    // No session runs after an import: the intention comes back as the draft.
    expect(useIntentionStore.getState()).toMatchObject({ currentIntention: null, draft: 'Write the intro' });
  });

  it('rejects invalid new fields in a backup', async () => {
    const snapshot = createBackupSnapshot();
    const bad = { ...snapshot, settingsStore: { ...snapshot.settingsStore, longBreakInterval: 99 } };
    expect(await importBackupText(JSON.stringify(bad))).toBe(false);
    const badIntention = { ...snapshot, intentionStore: { draft: 'x'.repeat(500) } };
    expect(await importBackupText(JSON.stringify(badIntention))).toBe(false);
  });

  it('marks an export for the backup reminder', async () => {
    const { exportData } = await import('../services/storage.service');
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    exportData();
    expect(readBackupReminderState().lastBackupAt).toBeGreaterThan(0);
  });

  it('settings files round-trip every setting and stay compatible with old files', async () => {
    let written = '';
    URL.createObjectURL = vi.fn((blob: Blob) => {
      const reader = new FileReader();
      reader.onload = () => { written = reader.result as string; };
      reader.readAsText(blob);
      return 'blob:x';
    });
    URL.revokeObjectURL = vi.fn();
    exportSettingsOnly();
    await vi.waitFor(() => expect(written).not.toBe(''));
    const file = JSON.parse(written);
    expect(SettingsFileSchema.safeParse(file).success).toBe(true);
    expect(file).toMatchObject({ ...custom, reflectionPromptEnabled: false });

    useSettingsStore.setState(defaults);
    useSessionStore.setState({ reflectionPromptEnabled: true });
    expect(await importSettingsOnly(new File([written], 'settings.json'))).toBe(true);
    expectCustomSettings();
    expect(useSessionStore.getState().reflectionPromptEnabled).toBe(false);

    // An old settings file (single track, no new fields) keeps current values.
    const { zenLayers: _l, longBreakInterval: _i, intentionPromptEnabled: _p, ...old } = file;
    void _l; void _i; void _p;
    useSettingsStore.setState({ longBreakInterval: 3 });
    expect(await importSettingsOnly(new File([JSON.stringify({ ...old, zenTrack: 'rain', zenVolume: 0.9 })], 'old.json'))).toBe(true);
    expect(useSettingsStore.getState().longBreakInterval).toBe(3);
    expect(useSettingsStore.getState().zenLayers).toEqual([{ track: 'rain', volume: 0.9 }]);
  });

  it('presets keep the long-break interval and mixer layers', () => {
    useSettingsStore.getState().addPreset('Deep');
    const preset = useSettingsStore.getState().presets[0];
    expect(preset.data.longBreakInterval).toBe(6);
    expect(preset.data.zenLayers).toEqual(custom.zenLayers);
    useSettingsStore.setState(defaults);
    useSettingsStore.getState().loadPreset(preset.id);
    expect(useSettingsStore.getState().longBreakInterval).toBe(6);
    expect(useSettingsStore.getState().zenLayers).toEqual(custom.zenLayers);
  });
});
