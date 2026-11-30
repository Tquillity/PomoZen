import { useTimeStore } from '../store/useTimeStore';
import { useTaskStore } from '../store/useTaskStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { compactSessions, useSessionStore } from '../store/useSessionStore';
import { useTagStore } from '../store/useTagStore';
import { sessionsToCsv } from '../utils/sessionCsv';
import { BackupFileSchema, SettingsFileSchema } from '../utils/persistSchemas';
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

/** Snapshot of all user data in the backup-file format accepted by `importData`. */
export const createBackupSnapshot = () => {
  const time = useTimeStore.getState();
  const tasks = useTaskStore.getState();
  const settings = useSettingsStore.getState();
  const sessionLog = useSessionStore.getState();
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
    settingsStore: {
      durations: settings.durations,
      themeColors: settings.themeColors,
      zenTrack: settings.zenTrack,
      zenVolume: settings.zenVolume,
      zenStrategy: settings.zenStrategy,
      dailyGoalPomodoros: settings.dailyGoalPomodoros,
      autoStartBreaks: settings.autoStartBreaks,
      autoStartPomodoros: settings.autoStartPomodoros,
      soundEnabled: settings.soundEnabled,
      notificationsEnabled: settings.notificationsEnabled,
      zenModeEnabled: settings.zenModeEnabled,
      presets: settings.presets,
    },
    sessionStore: {
      sessions: sessionLog.sessions,
      current: sessionLog.current,
      reflectionPromptEnabled: sessionLog.reflectionPromptEnabled,
    },
    tagStore: {
      tags: useTagStore.getState().tags,
    },
    timestamp: Date.now(),
    version: 4,
  };
};

export const exportData = () => {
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

/** Store the current data under IMPORT_BACKUP_KEY. Returns false if it could not be saved. */
const saveImportBackup = (): boolean => {
  const storage = createSafeStorage();
  const serialized = JSON.stringify(createBackupSnapshot());
  storage.setItem(IMPORT_BACKUP_KEY, serialized);
  return storage.getItem(IMPORT_BACKUP_KEY) === serialized;
};

export const importData = async (file: File): Promise<boolean> => {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    
    const result = BackupFileSchema.safeParse(parsed);
    if (!result.success) {
      throw new Error("Invalid backup file format");
    }

    const data = result.data;

    if (!confirm(IMPORT_CONFIRM_MESSAGE)) {
      return false;
    }

    if (!saveImportBackup()) {
      throw new ImportBackupError();
    }

    // Stop the running session (and the worker) before replacing state, so
    // no tick from the old session can touch the imported data.
    useTimeStore.getState().pauseTimer();

    const currentSettings = useSettingsStore.getState();
    const currentDurations = currentSettings.durations;
    const importedDurations = data.settingsStore?.durations;
    
    const effectiveDurations = importedDurations ?? currentDurations;

    if (data.settingsStore) {
      useSettingsStore.setState({
        durations: effectiveDurations,
        themeColors: data.settingsStore.themeColors ?? currentSettings.themeColors,
        zenTrack: data.settingsStore.zenTrack ?? currentSettings.zenTrack,
        zenVolume: data.settingsStore.zenVolume ?? currentSettings.zenVolume,
        zenStrategy: data.settingsStore.zenStrategy ?? currentSettings.zenStrategy,
        presets: data.settingsStore.presets ?? [],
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
      sessionEndAt: null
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
  }
};

export const exportSettingsOnly = () => {
    const settings = useSettingsStore.getState();
    const exportable = {
        durations: settings.durations,
        themeColors: settings.themeColors,
        zenTrack: settings.zenTrack,
        zenVolume: settings.zenVolume,
        zenStrategy: settings.zenStrategy,
        dailyGoalPomodoros: settings.dailyGoalPomodoros,
        autoStartBreaks: settings.autoStartBreaks,
        autoStartPomodoros: settings.autoStartPomodoros,
        presets: settings.presets,
        type: 'pomozen_settings' as const
    };
    downloadJSON(exportable, `pomozen-settings.json`);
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
        const currentSettings = useSettingsStore.getState();

        useSettingsStore.setState({
            durations: data.durations,
            themeColors: data.themeColors,
            zenTrack: data.zenTrack,
            zenVolume: data.zenVolume,
            zenStrategy: data.zenStrategy,
            dailyGoalPomodoros:
              data.dailyGoalPomodoros ?? currentSettings.dailyGoalPomodoros,
            autoStartBreaks:
              data.autoStartBreaks ?? currentSettings.autoStartBreaks,
            autoStartPomodoros:
              data.autoStartPomodoros ?? currentSettings.autoStartPomodoros,
            presets: data.presets
        });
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
