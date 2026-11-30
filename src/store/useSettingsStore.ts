import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { TimedMode, TimerMode } from '../types';
import { DEFAULT_BREAK_CATEGORY } from '../utils/breakIdeas';
import type { BreakCategory } from '../utils/breakIdeas';
import {
  clampBreathMinutes,
  clampBreathPace,
  DEFAULT_BREATH_MINUTES,
  DEFAULT_BREATH_PATTERN,
  DEFAULT_BREATH_VOICE,
} from '../utils/breathPatterns';
import type { BreathPatternId, BreathVoice } from '../utils/breathPatterns';
import type { GuidedRoutineId } from '../utils/guidedRoutines';
import { DEFAULT_FLOW_COLOR } from '../utils/focusModes';
import { MAX_ZEN_LAYERS, SettingsStoreSchema } from '../utils/persistSchemas';
import { createValidatedJSONStorage, isRecord, validatePersisted } from '../utils/persistence';

/** Keep in sync with `ZenTrackSchema` in persistSchemas. */
export type ZenTrack = 'rain' | 'white_noise' | 'forest' | 'brown_noise' | 'pink_noise';

export const ZEN_TRACKS: readonly ZenTrack[] = ['rain', 'forest', 'white_noise', 'brown_noise', 'pink_noise'];

/** Sound under guided breathing. Keep in sync with `BreathBackgroundSchema`. */
export type BreathBackground = 'none' | 'pad' | ZenTrack;
export const DEFAULT_BREATH_BACKGROUND: BreathBackground = 'pad';

/** One layer of the ambient sound mixer. */
export interface ZenLayer {
  track: ZenTrack;
  volume: number;
}

export { MAX_ZEN_LAYERS };

export interface Preset {
  id: string;
  name: string;
  data: {
    durations: Record<TimedMode, number>;
    themeColors: Record<TimerMode, string>;
    zenTrack: ZenTrack;
    zenVolume: number;
    zenStrategy: 'always' | 'break_only';
    zenLayers?: ZenLayer[];
    /** Added after the mixer; older presets keep the current interval. */
    longBreakInterval?: number;
  }
}

interface SettingsState {
  durations: Record<TimedMode, number>;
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
  /**
   * Sound mixer: up to three ambient tracks with their own volume.
   * `zenTrack` / `zenVolume` mirror the first layer for backups and presets.
   */
  zenLayers: ZenLayer[];
  /** Keep counting up after a focus session reaches 00:00 (until Finish). */
  overflowEnabled: boolean;
  /** Ask before giving up a focus session (reset, skip, mode switch). */
  commitmentMode: boolean;
  /** Show a gentle prompt (and optional breathing) when a break starts. */
  breakCoachingEnabled: boolean;
  /** Which kind of break ideas to suggest. */
  breakIdeaCategory: BreakCategory;
  /** Length of guided breathing, 1-5 minutes. */
  breathMinutes: number;
  /** Spoken cues during guided breathing. */
  breathVoiceEnabled: boolean;
  /** Which voice reads the cues. */
  breathVoice: BreathVoice;
  /** Last chosen breathing technique. */
  breathPattern: BreathPatternId;
  /** Sound under guided breathing: nothing, the synth pad, or an ambient track. */
  breathBackground: BreathBackground;
  /** Pace per technique (0.75 faster ... 1.5 slower); missing means normal. */
  breathPace: Partial<Record<BreathPatternId, number>>;
  /** Pace per guided routine (exercises, stretches, eye care, mindfulness). */
  routinePace: Partial<Record<GuidedRoutineId, number>>;
  /** Soft tick every second during focus. */
  tickingEnabled: boolean;
  /** First-run onboarding finished or dismissed. */
  onboarded: boolean;
  /** Pomodoros before a long break (2-8). */
  longBreakInterval: number;
  /** Ask "What will you do?" before a focus session. */
  intentionPromptEnabled: boolean;
  /** Web only: a monthly "Back up your data" reminder card. */
  backupReminderEnabled: boolean;

  updateDuration: (mode: TimedMode, minutes: number) => void;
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
  addZenLayer: (track: ZenTrack) => void;
  removeZenLayer: (index: number) => void;
  updateZenLayer: (index: number, patch: Partial<ZenLayer>) => void;
  toggleOverflow: () => void;
  toggleCommitmentMode: () => void;
  toggleBreakCoaching: () => void;
  setBreakIdeaCategory: (category: BreakCategory) => void;
  setBreathMinutes: (minutes: number) => void;
  toggleBreathVoice: () => void;
  setBreathVoice: (voice: BreathVoice) => void;
  setBreathPattern: (pattern: BreathPatternId) => void;
  setBreathBackground: (background: BreathBackground) => void;
  setBreathPace: (pattern: BreathPatternId, pace: number) => void;
  setRoutinePace: (routine: GuidedRoutineId, pace: number) => void;
  toggleTicking: () => void;
  completeOnboarding: () => void;
  setLongBreakInterval: (interval: number) => void;
  toggleIntentionPrompt: () => void;
  toggleBackupReminder: () => void;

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
  flow: DEFAULT_FLOW_COLOR,
};

// Pre-v6 defaults, which failed AA with white text (4.2:1 and 2.8:1).
const LEGACY_DEFAULT_THEME_COLORS: Record<TimedMode, string> = {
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
  (Object.keys(LEGACY_DEFAULT_THEME_COLORS) as TimedMode[]).forEach((mode) => {
    const value = next[mode];
    if (typeof value === 'string' && value.toLowerCase() === LEGACY_DEFAULT_THEME_COLORS[mode]) {
      next[mode] = DEFAULT_THEME_COLORS[mode];
    }
  });
  return next;
};

const DEFAULT_DURATIONS: Record<TimedMode, number> = { pomodoro: 25, short: 5, long: 15 };
const DEFAULT_DAILY_GOAL = 8;
const DEFAULT_ZEN_LAYERS: ZenLayer[] = [{ track: 'rain', volume: 0.5 }];

/**
 * Normalise a layer list: valid tracks only, no duplicate tracks, volumes in
 * 0..1, at most MAX_ZEN_LAYERS layers, never empty.
 */
export const normalizeZenLayers = (layers: readonly ZenLayer[] | undefined, fallback: ZenLayer): ZenLayer[] => {
  const seen = new Set<ZenTrack>();
  const result: ZenLayer[] = [];
  for (const layer of layers ?? []) {
    if (!ZEN_TRACKS.includes(layer.track) || seen.has(layer.track)) continue;
    seen.add(layer.track);
    result.push({ track: layer.track, volume: Math.min(1, Math.max(0, layer.volume)) });
    if (result.length === MAX_ZEN_LAYERS) break;
  }
  return result.length > 0 ? result : [fallback];
};

/** Mirror the first mixer layer into the legacy single-track fields. */
const withPrimaryMirror = (zenLayers: ZenLayer[]) => ({
  zenLayers,
  zenTrack: zenLayers[0].track,
  zenVolume: zenLayers[0].volume,
});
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
  | 'zenLayers'
  | 'overflowEnabled'
  | 'commitmentMode'
  | 'breakCoachingEnabled'
  | 'breakIdeaCategory'
  | 'breathMinutes'
  | 'breathVoiceEnabled'
  | 'breathVoice'
  | 'breathPattern'
  | 'breathBackground'
  | 'breathPace'
  | 'routinePace'
  | 'tickingEnabled'
  | 'onboarded'
  | 'longBreakInterval'
  | 'intentionPromptEnabled'
  | 'backupReminderEnabled'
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

  // v7 (planner): long-break interval and intention prompt.
  // Each step only fills in missing fields, so data written by either
  // branch that shipped a "v7" (planner or focus features) migrates correctly.
  const fillPlannerFields = (state: LegacySettingsState): LegacySettingsState => ({
    ...state,
    longBreakInterval: state.longBreakInterval ?? DEFAULT_LONG_BREAK_INTERVAL,
    intentionPromptEnabled: state.intentionPromptEnabled ?? true,
  });

  if (version < 7) {
    migratedState = fillPlannerFields(migratedState);
  }

  // v8 (focus features): sound mixer layers and onboarding.
  if (version < 8) {
    // Sound mixer: the single track becomes the first layer.
    const track = ZEN_TRACKS.includes(migratedState.zenTrack as ZenTrack)
      ? (migratedState.zenTrack as ZenTrack)
      : 'rain';
    const volume =
      typeof migratedState.zenVolume === 'number' &&
      migratedState.zenVolume >= 0 &&
      migratedState.zenVolume <= 1
        ? migratedState.zenVolume
        : 0.5;
    migratedState = {
      ...fillPlannerFields(migratedState),
      zenLayers: migratedState.zenLayers ?? [{ track, volume }],
      // Anyone with saved settings already knows the app: skip onboarding
      // (a focus-features v7 user keeps their own answer).
      onboarded: migratedState.onboarded ?? true,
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
      zenLayers: DEFAULT_ZEN_LAYERS,
      overflowEnabled: false,
      commitmentMode: false,
      breakCoachingEnabled: true,
      breakIdeaCategory: DEFAULT_BREAK_CATEGORY,
      breathMinutes: DEFAULT_BREATH_MINUTES,
      breathVoiceEnabled: true,
      breathVoice: DEFAULT_BREATH_VOICE,
      breathPattern: DEFAULT_BREATH_PATTERN,
      breathBackground: DEFAULT_BREATH_BACKGROUND,
      breathPace: {},
      routinePace: {},
      tickingEnabled: false,
      onboarded: false,
      longBreakInterval: DEFAULT_LONG_BREAK_INTERVAL,
      intentionPromptEnabled: true,
      backupReminderEnabled: true,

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
      setZenTrack: (track) => set((state) => {
        const [first, ...rest] = state.zenLayers;
        return withPrimaryMirror(
          normalizeZenLayers([{ track, volume: first?.volume ?? state.zenVolume }, ...rest.filter((l) => l.track !== track)], { track, volume: state.zenVolume })
        );
      }),
      setZenVolume: (volume) => set((state) => {
        const [first, ...rest] = state.zenLayers;
        const track = first?.track ?? state.zenTrack;
        return withPrimaryMirror(normalizeZenLayers([{ track, volume }, ...rest], { track, volume }));
      }),
      addZenLayer: (track) => set((state) => {
        if (state.zenLayers.length >= MAX_ZEN_LAYERS || state.zenLayers.some((l) => l.track === track)) {
          return {};
        }
        return withPrimaryMirror([...state.zenLayers, { track, volume: 0.5 }]);
      }),
      removeZenLayer: (index) => set((state) => {
        if (state.zenLayers.length <= 1) return {};
        return withPrimaryMirror(state.zenLayers.filter((_, i) => i !== index));
      }),
      updateZenLayer: (index, patch) => set((state) => {
        const current = state.zenLayers[index];
        if (!current) return {};
        if (patch.track && patch.track !== current.track && state.zenLayers.some((l) => l.track === patch.track)) {
          return {};
        }
        const next = state.zenLayers.map((layer, i) => (i === index ? { ...layer, ...patch } : layer));
        return withPrimaryMirror(normalizeZenLayers(next, current));
      }),
      toggleOverflow: () => set((state) => ({ overflowEnabled: !state.overflowEnabled })),
      toggleCommitmentMode: () => set((state) => ({ commitmentMode: !state.commitmentMode })),
      toggleBreakCoaching: () => set((state) => ({ breakCoachingEnabled: !state.breakCoachingEnabled })),
      setBreakIdeaCategory: (category) => set({ breakIdeaCategory: category }),
      setBreathMinutes: (minutes) => set({ breathMinutes: clampBreathMinutes(minutes) }),
      toggleBreathVoice: () => set((state) => ({ breathVoiceEnabled: !state.breathVoiceEnabled })),
      setBreathVoice: (voice) => set({ breathVoice: voice }),
      setBreathPattern: (pattern) => set({ breathPattern: pattern }),
      setBreathBackground: (background) => set({ breathBackground: background }),
      setBreathPace: (pattern, pace) =>
        set((state) => ({ breathPace: { ...state.breathPace, [pattern]: clampBreathPace(pace) } })),
      setRoutinePace: (routine, pace) =>
        set((state) => ({ routinePace: { ...state.routinePace, [routine]: clampBreathPace(pace) } })),
      toggleTicking: () => set((state) => ({ tickingEnabled: !state.tickingEnabled })),
      completeOnboarding: () => set({ onboarded: true }),
      setZenStrategy: (strategy) => set({ zenStrategy: strategy }),

      addPreset: (name) => {
        const { durations, themeColors, zenTrack, zenVolume, zenStrategy, zenLayers, longBreakInterval } = get();
        const newPreset: Preset = {
            id: crypto.randomUUID(),
            name,
            data: { durations, themeColors, zenTrack, zenVolume, zenStrategy, zenLayers, longBreakInterval }
        };
        set((state) => ({ presets: [...state.presets, newPreset] }));
      },

      deletePreset: (id) => set((state) => ({
        presets: state.presets.filter(p => p.id !== id)
      })),

      loadPreset: (id) => {
        const preset = get().presets.find(p => p.id === id);
        if (preset) {
            const primary: ZenLayer = { track: preset.data.zenTrack, volume: preset.data.zenVolume };
            set({
                durations: preset.data.durations,
                themeColors: { ...DEFAULT_THEME_COLORS, ...preset.data.themeColors },
                zenStrategy: preset.data.zenStrategy,
                ...(preset.data.longBreakInterval !== undefined
                  ? { longBreakInterval: clampInterval(preset.data.longBreakInterval) }
                  : {}),
                ...withPrimaryMirror(normalizeZenLayers(preset.data.zenLayers ?? [primary], primary)),
            });
        }
      },

      loadFactoryDefaults: () => {
          set({
              durations: DEFAULT_DURATIONS,
              themeColors: DEFAULT_THEME_COLORS,
              ...withPrimaryMirror(DEFAULT_ZEN_LAYERS),
              zenStrategy: 'always',
              dailyGoalPomodoros: DEFAULT_DAILY_GOAL,
              autoStartBreaks: false,
              autoStartPomodoros: false,
              soundEnabled: true,
              zenModeEnabled: false,
              overflowEnabled: false,
              commitmentMode: false,
              breakCoachingEnabled: true,
              breakIdeaCategory: DEFAULT_BREAK_CATEGORY,
              breathMinutes: DEFAULT_BREATH_MINUTES,
              breathVoiceEnabled: true,
              breathVoice: DEFAULT_BREATH_VOICE,
              breathPattern: DEFAULT_BREATH_PATTERN,
              breathBackground: DEFAULT_BREATH_BACKGROUND,
              breathPace: {},
              routinePace: {},
              tickingEnabled: false,
              longBreakInterval: DEFAULT_LONG_BREAK_INTERVAL,
              intentionPromptEnabled: true
          });
      },
      unlockAudio: () => set({ isAudioUnlocked: true }),
      setLongBreakInterval: (interval) => set({ longBreakInterval: clampInterval(interval) }),
      toggleIntentionPrompt: () => set((state) => ({
        intentionPromptEnabled: !state.intentionPromptEnabled
      })),
      toggleBackupReminder: () => set((state) => ({
        backupReminderEnabled: !state.backupReminderEnabled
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
      version: 8,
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
        zenLayers: state.zenLayers,
        overflowEnabled: state.overflowEnabled,
        commitmentMode: state.commitmentMode,
        breakCoachingEnabled: state.breakCoachingEnabled,
        breakIdeaCategory: state.breakIdeaCategory,
        breathMinutes: state.breathMinutes,
        breathVoiceEnabled: state.breathVoiceEnabled,
        breathVoice: state.breathVoice,
        breathPattern: state.breathPattern,
        breathBackground: state.breathBackground,
        breathPace: state.breathPace,
        routinePace: state.routinePace,
        tickingEnabled: state.tickingEnabled,
        onboarded: state.onboarded,
        longBreakInterval: state.longBreakInterval,
        intentionPromptEnabled: state.intentionPromptEnabled,
        backupReminderEnabled: state.backupReminderEnabled
      }),
      migrate: (persistedState: unknown, version: number): PersistedSettingsState =>
        migrateSettingsState(persistedState, version),
      merge: (persistedState, currentState) => {
        const data = validatePersisted(SETTINGS_STORAGE_KEY, SettingsStoreSchema, persistedState);
        if (!data) return currentState;
        const { autoStart: _legacyAutoStart, zenLayers, ...rest } = data;
        void _legacyAutoStart;
        const merged: SettingsState = { ...currentState, ...rest };
        const primary: ZenLayer = { track: merged.zenTrack, volume: merged.zenVolume };
        return {
          ...merged,
          ...withPrimaryMirror(normalizeZenLayers(zenLayers ?? [primary], primary)),
        };
      }
    }
  )
);

// Backups / settings files written before the mixer only carry zenTrack and
// zenVolume. When those change on their own (import, setState), keep the
// first mixer layer in step so the two never disagree.
useSettingsStore.subscribe((state, previous) => {
  if (state.zenLayers !== previous.zenLayers) return;
  if (state.zenTrack === previous.zenTrack && state.zenVolume === previous.zenVolume) return;
  const first = state.zenLayers[0];
  if (first && first.track === state.zenTrack && first.volume === state.zenVolume) return;
  const primary: ZenLayer = { track: state.zenTrack, volume: state.zenVolume };
  useSettingsStore.setState({
    zenLayers: normalizeZenLayers(
      [primary, ...state.zenLayers.slice(1).filter((layer) => layer.track !== primary.track)],
      primary
    ),
  });
});
