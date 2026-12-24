import { useTimeStore } from '../store/useTimeStore';
import { useTaskStore } from '../store/useTaskStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { compactSessions, useSessionStore } from '../store/useSessionStore';
import { useTagStore } from '../store/useTagStore';
import { useIntentionStore } from '../store/useIntentionStore';
import { normalizeZenLayers } from '../store/useSettingsStore';
import { markBackupTaken } from '../utils/backupReminder';
import { sessionsToCsv } from '../utils/sessionCsv';
import { BackupFileSchema, SettingsFileSchema } from '../utils/persistSchemas';
import type { ZenLayer } from '../store/useSettingsStore';
import { createSafeStorage } from '../utils/storageWrapper';

/** localStorage key holding the automatic backup taken right before an import. */
export const IMPORT_BACKUP_KEY = 'pomozen-backup-before-import';

/** Prefixes of every localStorage key PomoZen owns (stores, backups, corrupt copies). */
const POMOZEN_KEY_PREFIXES = ['pomo-', 'pomozen'];

export const IMPORT_CONFIRM_MESSAGE =
  'Importing will replace your current tasks, history, session log, tags and settings. ' +
  'A backup of your current data is saved automatically first. Continue?';

const downloadText = (contents: string, filename: string, mimeType: string) => {
  // desktop:start — native "Save as" dialog in the Tauri app (dead code on web).
  if (import.meta.env.MODE === 'desktop' && '__TAURI_INTERNALS__' in window) {
    void import('./desktopFiles').then((m) => m.saveTextFileDesktop(filename, contents));
    return;
  }
  // desktop:end
  const blob = new Blob([contents], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 100);
};

const downloadJSON = (data: unknown, filename: string) =>
  downloadText(JSON.stringify(data, null, 2), filename, 'application/json');

/** Download the session log as CSV (spreadsheet friendly). */
export const exportSessionsCsv = () => {
  downloadText(
    sessionsToCsv(useSessionStore.getState().sessions, useTagStore.getState().tags),
    `pomozen-sessions-${new Date().toISOString().slice(0, 10)}.csv`,
    'text/csv;charset=utf-8'
  );
};

/**
 * Every user-facing setting, as written to backups and settings files.
 * Device/runtime state (fullscreen, audio unlock) is left out.
 */
const pickExportableSettings = () => {
  const settings = useSettingsStore.getState();
  return {
    durations: settings.durations,
    themeColors: settings.themeColors,
    zenTrack: settings.zenTrack,
    zenVolume: settings.zenVolume,
    zenStrategy: settings.zenStrategy,
    zenLayers: settings.zenLayers,
    dailyGoalPomodoros: settings.dailyGoalPomodoros,
    autoStartBreaks: settings.autoStartBreaks,
    autoStartPomodoros: settings.autoStartPomodoros,
    soundEnabled: settings.soundEnabled,
    notificationsEnabled: settings.notificationsEnabled,
    zenModeEnabled: settings.zenModeEnabled,
    overflowEnabled: settings.overflowEnabled,
    commitmentMode: settings.commitmentMode,
    breakCoachingEnabled: settings.breakCoachingEnabled,
    breakIdeaCategory: settings.breakIdeaCategory,
    breathMinutes: settings.breathMinutes,
    breathVoiceEnabled: settings.breathVoiceEnabled,
    breathVoice: settings.breathVoice,
    breathPattern: settings.breathPattern,
    breathBackground: settings.breathBackground,
    breathPace: settings.breathPace,
    routinePace: settings.routinePace,
    tickingEnabled: settings.tickingEnabled,
    onboarded: settings.onboarded,
    longBreakInterval: settings.longBreakInterval,
    intentionPromptEnabled: settings.intentionPromptEnabled,
    backupReminderEnabled: settings.backupReminderEnabled,
    presets: settings.presets,
  };
};

/** Snapshot of all user data in the backup-file format accepted by `importData`. */
export const createBackupSnapshot = () => {
  const time = useTimeStore.getState();
  const tasks = useTaskStore.getState();
  const sessionLog = useSessionStore.getState();
  const intention = useIntentionStore.getState();
  return {
    timeStore: {
      mode: time.mode,
      pomodorosCompleted: time.pomodorosCompleted,
      timeLeft: time.timeLeft,
      isRunning: time.isRunning,
      sessionEndAt: time.sessionEndAt,
      history: time.history,
    },
    taskStore: {
      tasks: tasks.tasks,
      activeTaskId: tasks.activeTaskId,
    },
    settingsStore: pickExportableSettings(),
    sessionStore: {
      sessions: sessionLog.sessions,
      current: sessionLog.current,
      reflectionPromptEnabled: sessionLog.reflectionPromptEnabled,
    },
    tagStore: {
      tags: useTagStore.getState().tags,
    },
    intentionStore: {
      draft: intention.draft,
      currentIntention: intention.currentIntention,
    },
    timestamp: Date.now(),
    version: 4,
  };
};

/** Imported mixer layers (or the legacy single track) with the mirrored primary fields. */
const resolveZenLayers = (
  layers: ZenLayer[] | undefined,
  primary: ZenLayer
): { zenLayers: ZenLayer[]; zenTrack: ZenLayer['track']; zenVolume: number } => {
  const zenLayers = normalizeZenLayers(layers ?? [primary], primary);
  return { zenLayers, zenTrack: zenLayers[0].track, zenVolume: zenLayers[0].volume };
};

export const exportData = () => {
  markBackupTaken();
  downloadJSON(
    createBackupSnapshot(),
    `pomozen-backup-${new Date().toISOString().slice(0, 10)}.json`
  );
};

/**
 * Collect the raw (unparsed) localStorage values of every PomoZen key.
 * Works even when the stored JSON is corrupt, so it is safe to use from the
 * error screen.
 */
export const collectRawPomozenData = (): Record<string, string> => {
  const raw: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && POMOZEN_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        const value = localStorage.getItem(key);
        if (value !== null) {
          raw[key] = value;
        }
      }
    }
  } catch {
    // Storage unavailable: export whatever was collected.
  }
  return raw;
};

/** Download the raw localStorage data of all PomoZen keys as JSON. */
export const exportRawLocalStorage = () => {
  downloadJSON(
    {
      type: 'pomozen_raw_localstorage',
      exportedAt: new Date().toISOString(),
      data: collectRawPomozenData(),
    },
    `pomozen-raw-data-${new Date().toISOString().slice(0, 10)}.json`
  );
};

class ImportBackupError extends Error {
  constructor() {
    super('Could not back up current data before import');
  }
}

/**
 * Store the current data under IMPORT_BACKUP_KEY. Returns the saved JSON, or
 * null if it could not be saved.
 */
const saveImportBackup = (): string | null => {
  const storage = createSafeStorage();
  const serialized = JSON.stringify(createBackupSnapshot());
  storage.setItem(IMPORT_BACKUP_KEY, serialized);
  return storage.getItem(IMPORT_BACKUP_KEY) === serialized ? serialized : null;
};

/** Desktop: also keep the pre-import data as a file in the backups folder. */
const savePreImportBackupFile = async (snapshot: string) => {
  // desktop:start (dead code on web)
  if (import.meta.env.MODE === 'desktop' && '__TAURI_INTERNALS__' in window) {
    const { writeBackupFile, preImportBackupName } = await import('./desktopDataStore');
    await writeBackupFile(preImportBackupName(Date.now()), snapshot, true);
  }
  // desktop:end
};

export const importData = async (file: File): Promise<boolean> => {
  try {
    return await importBackupText(await file.text());
  } catch {
    return reportImportError(new Error('unreadable file'));
  }
};

const reportImportError = (error: unknown): false => {
  const message =
    error instanceof ImportBackupError
      ? 'Import cancelled: your current data could not be backed up first (storage may be full).'
      : 'Failed to import file. It may be corrupt or invalid.';
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('storage-error', {
      detail: { message }
    }));
  }
  return false;
};

/**
 * Validate and import a full backup (JSON text). Asks for confirmation and
 * saves the current data first; returns false when cancelled or invalid.
 */
export const importBackupText = async (text: string): Promise<boolean> => {
  try {
    const parsed = JSON.parse(text);
    
    const result = BackupFileSchema.safeParse(parsed);
    if (!result.success) {
      throw new Error("Invalid backup file format");
    }

    const data = result.data;

    if (!confirm(IMPORT_CONFIRM_MESSAGE)) {
      return false;
    }

    const preImport = saveImportBackup();
    if (!preImport) {
      throw new ImportBackupError();
    }
    try {
      await savePreImportBackupFile(preImport);
    } catch {
      // The localStorage copy above is the guaranteed one.
    }

    // Stop the running session (and the worker) before replacing state, so
    // no tick from the old session can touch the imported data.
    useTimeStore.getState().pauseTimer();

    const currentSettings = useSettingsStore.getState();
    const currentDurations = currentSettings.durations;
    const importedDurations = data.settingsStore?.durations;
    
    const effectiveDurations = importedDurations ?? currentDurations;

    if (data.settingsStore) {
      const imported = data.settingsStore;
      useSettingsStore.setState({
        durations: effectiveDurations,
        themeColors: imported.themeColors ?? currentSettings.themeColors,
        ...resolveZenLayers(imported.zenLayers, {
          track: imported.zenTrack ?? currentSettings.zenTrack,
          volume: imported.zenVolume ?? currentSettings.zenVolume,
        }),
        overflowEnabled: imported.overflowEnabled ?? currentSettings.overflowEnabled,
        commitmentMode: imported.commitmentMode ?? currentSettings.commitmentMode,
        breakCoachingEnabled: imported.breakCoachingEnabled ?? currentSettings.breakCoachingEnabled,
        breakIdeaCategory: imported.breakIdeaCategory ?? currentSettings.breakIdeaCategory,
        breathMinutes: imported.breathMinutes ?? currentSettings.breathMinutes,
        breathVoiceEnabled: imported.breathVoiceEnabled ?? currentSettings.breathVoiceEnabled,
        breathVoice: imported.breathVoice ?? currentSettings.breathVoice,
        breathPattern: imported.breathPattern ?? currentSettings.breathPattern,
        breathBackground: imported.breathBackground ?? currentSettings.breathBackground,
        breathPace: imported.breathPace ?? currentSettings.breathPace,
        routinePace: imported.routinePace ?? currentSettings.routinePace,
        tickingEnabled: imported.tickingEnabled ?? currentSettings.tickingEnabled,
        onboarded: imported.onboarded ?? currentSettings.onboarded,
        longBreakInterval: imported.longBreakInterval ?? currentSettings.longBreakInterval,
        intentionPromptEnabled: imported.intentionPromptEnabled ?? currentSettings.intentionPromptEnabled,
        backupReminderEnabled: imported.backupReminderEnabled ?? currentSettings.backupReminderEnabled,
        zenStrategy: data.settingsStore.zenStrategy ?? currentSettings.zenStrategy,
        presets: data.settingsStore.presets ?? currentSettings.presets,
        dailyGoalPomodoros:
          data.settingsStore.dailyGoalPomodoros ?? currentSettings.dailyGoalPomodoros,
        autoStartBreaks:
          data.settingsStore.autoStartBreaks ??
          data.settingsStore.autoStart ??
          currentSettings.autoStartBreaks,
        autoStartPomodoros:
          data.settingsStore.autoStartPomodoros ??
          data.settingsStore.autoStart ??
          currentSettings.autoStartPomodoros,
        soundEnabled: data.settingsStore.soundEnabled ?? currentSettings.soundEnabled,
        notificationsEnabled:
          data.settingsStore.notificationsEnabled ?? currentSettings.notificationsEnabled,
        zenModeEnabled: data.settingsStore.zenModeEnabled ?? currentSettings.zenModeEnabled
      });
    }

    const fallbackDuration =
      data.timeStore.mode === 'flow' ? 0 : effectiveDurations[data.timeStore.mode] * 60;

    useTimeStore.setState({ 
      mode: data.timeStore.mode, 
      pomodorosCompleted: data.timeStore.pomodorosCompleted,
      timeLeft: data.timeStore.timeLeft ?? fallbackDuration,
      isRunning: false,
      history: data.timeStore.history ?? {},
      sessionEndAt: null,
      // Drop any Flow/overtime run in progress so its elapsed time doesn't
      // carry over onto the imported data.
      countUpSeconds: 0,
      flowStartedAt: null,
      overflowStartedAt: null,
      breakReturnsToFlow: false,
      flowBreakProposal: null,
    });
    
    if (data.tagStore) {
      useTagStore.setState({ tags: data.tagStore.tags });
    }

    // Older backups (before v4) carry no session log: keep the current one.
    if (data.sessionStore) {
      useSessionStore.setState({
        sessions: compactSessions(data.sessionStore.sessions),
        reflectionPromptEnabled:
          data.sessionStore.reflectionPromptEnabled ?? useSessionStore.getState().reflectionPromptEnabled,
      });
    }
    // The timer was stopped above, so no session is in progress any more.
    useSessionStore.setState({ current: null, pendingReflectionId: null });

    // No session is running after an import: an imported intention is
    // offered again as the draft. Older backups keep the current draft.
    if (data.intentionStore) {
      useIntentionStore.setState({
        currentIntention: null,
        draft: data.intentionStore.currentIntention ?? data.intentionStore.draft ?? '',
      });
    } else {
      useIntentionStore.getState().clearIntention(true);
    }

    const importedActiveId = data.taskStore.activeTaskId ?? null;
    useTaskStore.setState({
      tasks: data.taskStore.tasks,
      activeTaskId:
        importedActiveId && data.taskStore.tasks.some((t) => t.id === importedActiveId)
          ? importedActiveId
          : null
    });
    
    return true;
  } catch (error) {
    return reportImportError(error);
  }
};

export const exportSettingsOnly = () => {
  const { onboarded: _onboarded, notificationsEnabled: _notifications, ...settings } =
    pickExportableSettings();
  void _onboarded;
  void _notifications;
  downloadJSON(
    {
      ...settings,
      reflectionPromptEnabled: useSessionStore.getState().reflectionPromptEnabled,
      type: 'pomozen_settings' as const,
    },
    `pomozen-settings.json`
  );
};

export const importSettingsOnly = async (file: File): Promise<boolean> => {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);

    const result = SettingsFileSchema.safeParse(parsed);
    if (!result.success) {
      throw new Error("Invalid settings file format");
    }

    const data = result.data;
    const current = useSettingsStore.getState();

    useSettingsStore.setState({
      durations: data.durations,
      themeColors: data.themeColors,
      ...resolveZenLayers(data.zenLayers, { track: data.zenTrack, volume: data.zenVolume }),
      zenStrategy: data.zenStrategy,
      dailyGoalPomodoros: data.dailyGoalPomodoros ?? current.dailyGoalPomodoros,
      autoStartBreaks: data.autoStartBreaks ?? current.autoStartBreaks,
      autoStartPomodoros: data.autoStartPomodoros ?? current.autoStartPomodoros,
      soundEnabled: data.soundEnabled ?? current.soundEnabled,
      zenModeEnabled: data.zenModeEnabled ?? current.zenModeEnabled,
      overflowEnabled: data.overflowEnabled ?? current.overflowEnabled,
      commitmentMode: data.commitmentMode ?? current.commitmentMode,
      breakCoachingEnabled: data.breakCoachingEnabled ?? current.breakCoachingEnabled,
      breakIdeaCategory: data.breakIdeaCategory ?? current.breakIdeaCategory,
      breathMinutes: data.breathMinutes ?? current.breathMinutes,
      breathVoiceEnabled: data.breathVoiceEnabled ?? current.breathVoiceEnabled,
      breathVoice: data.breathVoice ?? current.breathVoice,
      breathPattern: data.breathPattern ?? current.breathPattern,
      breathBackground: data.breathBackground ?? current.breathBackground,
      breathPace: data.breathPace ?? current.breathPace,
      routinePace: data.routinePace ?? current.routinePace,
      tickingEnabled: data.tickingEnabled ?? current.tickingEnabled,
      longBreakInterval: data.longBreakInterval ?? current.longBreakInterval,
      intentionPromptEnabled: data.intentionPromptEnabled ?? current.intentionPromptEnabled,
      backupReminderEnabled: data.backupReminderEnabled ?? current.backupReminderEnabled,
      presets: data.presets,
    });
    if (data.reflectionPromptEnabled !== undefined) {
      useSessionStore.setState({ reflectionPromptEnabled: data.reflectionPromptEnabled });
    }
    return true;
  } catch {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('storage-error', {
        detail: { message: 'Invalid settings file. It may be corrupt or invalid.' }
      }));
    }
    return false;
  }
};
