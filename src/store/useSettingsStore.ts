import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { TimerMode } from '../types';
import { SettingsStoreSchema } from '../utils/persistSchemas';
import { createValidatedJSONStorage, isRecord, validatePersisted } from '../utils/persistence';

export type ZenTrack = 'rain' | 'white_noise' | 'forest';

export interface Preset {
  id: string;
  name: string;
  data: {
    durations: Record<TimerMode, number>;
    themeColors: Record<TimerMode, string>;
    zenTrack: ZenTrack;
    zenVolume: number;
    zenStrategy: 'always' | 'break_only';
  }
}

interface SettingsState {
  durations: Record<TimerMode, number>;
  themeColors: Record<TimerMode, string>;
  dailyGoalPomodoros: number;
  autoStartBreaks: boolean;
  autoStartPomodoros: boolean;
  soundEnabled: boolean;
  isFocusMode: boolean;
  zenModeEnabled: boolean;
  zenTrack: ZenTrack;
  zenVolume: number;
  zenStrategy: 'always' | 'break_only';
  presets: Preset[];
  isAudioUnlocked: boolean;
  notificationsEnabled: boolean;
  /** Pomodoros before a long break (2-8). */
  longBreakInterval: number;
  /** Ask "What will you do?" before a focus session. */
  intentionPromptEnabled: boolean;
  
  updateDuration: (mode: TimerMode, minutes: number) => void;
  setDailyGoalPomodoros: (goal: number) => void;
  setThemeColor: (mode: TimerMode, color: string) => void;
  resetThemeColors: () => void;
  toggleAutoStartBreaks: () => void;
  toggleAutoStartPomodoros: () => void;
  toggleSound: () => void;
  toggleFocusMode: () => void;
  
  toggleZenMode: () => void;
  setZenTrack: (track: ZenTrack) => void;
  setZenVolume: (volume: number) => void;
  setZenStrategy: (strategy: 'always' | 'break_only') => void;
  toggleNotifications: () => void;
  setLongBreakInterval: (interval: number) => void;
  toggleIntentionPrompt: () => void;

  addPreset: (name: string) => void;
  deletePreset: (id: string) => void;
  loadPreset: (id: string) => void;
  loadFactoryDefaults: () => void;
  unlockAudio: () => void;
}

// Defaults keep >= 4.5:1 contrast against the white UI text (WCAG AA).
export const DEFAULT_THEME_COLORS: Record<TimerMode, string> = {
  pomodoro: '#a84b4b',
  short: '#2a7266',
  long: '#2c5578',
};

// Pre-v6 defaults, which failed AA with white text (4.2:1 and 2.8:1).
const LEGACY_DEFAULT_THEME_COLORS: Record<TimerMode, string> = {
  pomodoro: '#c15c5c',
  short: '#52a89a',
  long: '#2c5578',
};

/**
 * Swaps any colour still equal to a legacy default for the new default.
 * Colours the user picked themselves are left untouched.
 */
export const migrateLegacyThemeColors = (
  colors: Partial<Record<TimerMode, unknown>> | undefined
): Partial<Record<TimerMode, unknown>> | undefined => {
  if (!colors || typeof colors !== 'object') return colors;
  const next = { ...colors };
  (Object.keys(LEGACY_DEFAULT_THEME_COLORS) as TimerMode[]).forEach((mode) => {
    const value = next[mode];
    if (typeof value === 'string' && value.toLowerCase() === LEGACY_DEFAULT_THEME_COLORS[mode]) {
      next[mode] = DEFAULT_THEME_COLORS[mode];
    }
  });
  return next;
};

const DEFAULT_DURATIONS = { pomodoro: 25, short: 5, long: 15 };
const DEFAULT_DAILY_GOAL = 8;
export const DEFAULT_LONG_BREAK_INTERVAL = 4;

const clampInterval = (value: number) =>
  Number.isFinite(value) ? Math.min(8, Math.max(2, Math.round(value))) : DEFAULT_LONG_BREAK_INTERVAL;

export const SETTINGS_STORAGE_KEY = 'pomo-settings-storage';

type PersistedSettingsState = Pick<
  SettingsState,
  | 'durations'
  | 'themeColors'
  | 'dailyGoalPomodoros'
  | 'autoStartBreaks'
  | 'autoStartPomodoros'
  | 'soundEnabled'
  | 'zenModeEnabled'
  | 'zenTrack'
  | 'zenVolume'
  | 'zenStrategy'
  | 'presets'
  | 'notificationsEnabled'
  | 'longBreakInterval'
  | 'intentionPromptEnabled'
>;

/** Shape of settings written by older app versions (all fields optional). */
type LegacySettingsState = Partial<PersistedSettingsState> & {
  savedPreset?: Preset['data'];
  autoStart?: boolean;
};

/**
 * Migrate persisted settings from older versions.
 * The result is validated (and salvaged) by `merge` afterwards.
 */
export const migrateSettingsState = (
  persistedState: unknown,
  version: number
): PersistedSettingsState => {
  const state: LegacySettingsState = isRecord(persistedState)
    ? (persistedState as LegacySettingsState)
    : {};

  let migratedState: LegacySettingsState = state;

  if (version === 3) {
    const { savedPreset, ...rest } = state;
    migratedState = {
      ...rest,
      presets: savedPreset
        ? [{ id: 'migrated-legacy-preset', name: 'My Saved Preset', data: savedPreset }]
        : [],
    };
  } else if (version < 3) {
    migratedState = { ...state, presets: [] };
  }

  if (version < 5) {
    const { autoStart, ...rest } = migratedState;
    const legacyAutoStart = autoStart ?? false;
    migratedState = {
      ...rest,
      dailyGoalPomodoros: rest.dailyGoalPomodoros ?? DEFAULT_DAILY_GOAL,
      autoStartBreaks: rest.autoStartBreaks ?? legacyAutoStart,
      autoStartPomodoros: rest.autoStartPomodoros ?? legacyAutoStart,
    };
  }

  if (version < 6 && migratedState.themeColors) {
    migratedState = {
      ...migratedState,
      themeColors: migrateLegacyThemeColors(migratedState.themeColors) as typeof migratedState.themeColors,
    };
  }

  if (version < 7) {
    migratedState = {
      ...migratedState,
      longBreakInterval: migratedState.longBreakInterval ?? DEFAULT_LONG_BREAK_INTERVAL,
      intentionPromptEnabled: migratedState.intentionPromptEnabled ?? true,
    };
  }

  // Missing fields are filled from current defaults by `merge`.
  return migratedState as PersistedSettingsState;
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      durations: DEFAULT_DURATIONS,
      themeColors: DEFAULT_THEME_COLORS,
      dailyGoalPomodoros: DEFAULT_DAILY_GOAL,
      autoStartBreaks: false,
      autoStartPomodoros: false,
      soundEnabled: true,
      isFocusMode: false,
      
      zenModeEnabled: false,
      zenTrack: 'rain',
      zenVolume: 0.5,
      zenStrategy: 'always',
      presets: [],
      isAudioUnlocked: false,
      notificationsEnabled: false,
      longBreakInterval: DEFAULT_LONG_BREAK_INTERVAL,
      intentionPromptEnabled: true,

      updateDuration: (mode, minutes) => set((state) => ({
        durations: { ...state.durations, [mode]: minutes }
      })),
      setDailyGoalPomodoros: (goal) => set({
        dailyGoalPomodoros: Math.min(24, Math.max(1, goal))
      }),
      setThemeColor: (mode, color) => set((state) => ({
        themeColors: { ...state.themeColors, [mode]: color }
      })),
      resetThemeColors: () => set({ themeColors: DEFAULT_THEME_COLORS }),
      
      toggleAutoStartBreaks: () => set((state) => ({
        autoStartBreaks: !state.autoStartBreaks
      })),
      toggleAutoStartPomodoros: () => set((state) => ({
        autoStartPomodoros: !state.autoStartPomodoros
      })),
      toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),
      toggleFocusMode: () => set((state) => ({ isFocusMode: !state.isFocusMode })),
      
      toggleZenMode: () => set((state) => ({ zenModeEnabled: !state.zenModeEnabled })),
      setZenTrack: (track) => set({ zenTrack: track }),
      setZenVolume: (volume) => set({ zenVolume: volume }),
      setZenStrategy: (strategy) => set({ zenStrategy: strategy }),

      addPreset: (name) => {
        const { durations, themeColors, zenTrack, zenVolume, zenStrategy } = get();
        const newPreset: Preset = {
            id: crypto.randomUUID(),
            name,
            data: { durations, themeColors, zenTrack, zenVolume, zenStrategy }
        };
        set((state) => ({ presets: [...state.presets, newPreset] }));
      },

      deletePreset: (id) => set((state) => ({
        presets: state.presets.filter(p => p.id !== id)
      })),

      loadPreset: (id) => {
        const preset = get().presets.find(p => p.id === id);
        if (preset) {
            set({
                durations: preset.data.durations,
                themeColors: preset.data.themeColors,
                zenTrack: preset.data.zenTrack,
                zenVolume: preset.data.zenVolume,
                zenStrategy: preset.data.zenStrategy
            });
        }
      },

      loadFactoryDefaults: () => {
          set({
              durations: DEFAULT_DURATIONS,
              themeColors: DEFAULT_THEME_COLORS,
              zenTrack: 'rain',
              zenVolume: 0.5,
              zenStrategy: 'always',
              dailyGoalPomodoros: DEFAULT_DAILY_GOAL,
              autoStartBreaks: false,
              autoStartPomodoros: false,
              soundEnabled: true,
              zenModeEnabled: false,
              longBreakInterval: DEFAULT_LONG_BREAK_INTERVAL,
              intentionPromptEnabled: true
          });
      },
      unlockAudio: () => set({ isAudioUnlocked: true }),
      setLongBreakInterval: (interval) => set({ longBreakInterval: clampInterval(interval) }),
      toggleIntentionPrompt: () => set((state) => ({
        intentionPromptEnabled: !state.intentionPromptEnabled
      })),
      toggleNotifications: () => {
        const current = get().notificationsEnabled;
        if (!('Notification' in window)) {
          set({ notificationsEnabled: false });
          return;
        }

        if (Notification.permission === 'denied') {
          set({ notificationsEnabled: false });
          return;
        }

        if (!current && Notification.permission === 'default') {
          Notification.requestPermission().then((permission) => {
            set({ notificationsEnabled: permission === 'granted' });
          });
        } else {
          set({ notificationsEnabled: !current });
        }
      }
    }),
    {
      name: SETTINGS_STORAGE_KEY,
      version: 7,
      storage: createValidatedJSONStorage<PersistedSettingsState>(),
      partialize: (state): PersistedSettingsState => ({
        durations: state.durations,
        themeColors: state.themeColors,
        dailyGoalPomodoros: state.dailyGoalPomodoros,
        autoStartBreaks: state.autoStartBreaks,
        autoStartPomodoros: state.autoStartPomodoros,
        soundEnabled: state.soundEnabled,
        zenModeEnabled: state.zenModeEnabled,
        zenTrack: state.zenTrack,
        zenVolume: state.zenVolume,
        zenStrategy: state.zenStrategy,
        presets: state.presets,
        notificationsEnabled: state.notificationsEnabled,
        longBreakInterval: state.longBreakInterval,
        intentionPromptEnabled: state.intentionPromptEnabled
      }),
      migrate: (persistedState: unknown, version: number): PersistedSettingsState =>
        migrateSettingsState(persistedState, version),
      merge: (persistedState, currentState) => {
        const data = validatePersisted(SETTINGS_STORAGE_KEY, SettingsStoreSchema, persistedState);
        if (!data) return currentState;
        const { autoStart: _legacyAutoStart, ...rest } = data;
        void _legacyAutoStart;
        return { ...currentState, ...rest };
      }
    }
  )
);
