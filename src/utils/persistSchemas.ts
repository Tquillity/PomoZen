/**
 * @fileoverview Shared Zod schemas for persisted and imported PomoZen data.
 *
 * Used both when hydrating the Zustand stores from localStorage and when
 * importing a backup file, so the two paths accept exactly the same data.
 * Caps are deliberately generous: they exist to reject garbage, never a
 * long-time user's own data.
 *
 * Lives in utils (not in storage.service) so the stores can import it without
 * creating a circular import (storage.service imports the stores).
 *
 * @module persistSchemas
 */

import { z } from 'zod';

import { DEFAULT_FLOW_COLOR } from './focusModes';

export const TimerModeSchema = z.enum(['pomodoro', 'short', 'long', 'flow']);

/** History keys are calendar days, formatted `YYYY-MM-DD`. */
export const HistoryDateKeySchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/);

export const DailyStatsSchema = z.object({
  pomodoro: z.number().int().min(0),
  short: z.number().int().min(0),
  long: z.number().int().min(0),
});

export const HistorySchema = z.record(HistoryDateKeySchema, DailyStatsSchema);

export const TimeStoreSchema = z.object({
  mode: TimerModeSchema,
  pomodorosCompleted: z.number().int().min(0).max(10_000_000),
  timeLeft: z.number().int().min(0).optional(),
  isRunning: z.boolean().optional(),
  sessionEndAt: z.number().int().min(0).nullable().optional(),
  history: HistorySchema.optional(),
  // v4: Flow mode and overflow (count-up) anchors.
  overflowStartedAt: z.number().int().min(0).nullable().optional(),
  flowStartedAt: z.number().int().min(0).nullable().optional(),
  countUpSeconds: z.number().int().min(0).optional(),
  breakReturnsToFlow: z.boolean().optional(),
});

export const TaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().max(1000),
  completed: z.boolean(),
  estPomodoros: z.number().int().min(1).max(1000),
  actPomodoros: z.number().int().min(0).max(10_000_000),
});

export const TaskStoreSchema = z.object({
  tasks: z.array(TaskSchema).max(100_000),
  activeTaskId: z.string().nullable().optional(),
});

const DurationsSchema = z.object({
  pomodoro: z.number().int().min(1).max(60),
  short: z.number().int().min(1).max(60),
  long: z.number().int().min(1).max(60),
});

const HexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

const ThemeColorsSchema = z.object({
  pomodoro: HexColorSchema,
  short: HexColorSchema,
  long: HexColorSchema,
  // Added with Flow mode; older data and backups get the default.
  flow: HexColorSchema.default(DEFAULT_FLOW_COLOR),
});

/** Keep in sync with `ZenTrack` in useSettingsStore. */
export const ZenTrackSchema = z.enum(['rain', 'white_noise', 'forest', 'brown_noise', 'pink_noise']);

/** Up to three layered ambient tracks, each with its own volume. */
export const MAX_ZEN_LAYERS = 3;
export const ZenLayerSchema = z.object({
  track: ZenTrackSchema,
  volume: z.number().min(0).max(1),
});
export const ZenLayersSchema = z.array(ZenLayerSchema).max(MAX_ZEN_LAYERS);
const ZenStrategySchema = z.enum(['always', 'break_only']);

export const PresetSchema = z.object({
  id: z.string(),
  name: z.string().max(500),
  data: z.object({
    durations: DurationsSchema,
    themeColors: ThemeColorsSchema,
    zenTrack: ZenTrackSchema,
    zenVolume: z.number().min(0).max(1),
    zenStrategy: ZenStrategySchema,
    zenLayers: ZenLayersSchema.optional(),
  }),
});

export const SettingsStoreSchema = z.object({
  durations: DurationsSchema.optional(),
  themeColors: ThemeColorsSchema.optional(),
  zenTrack: ZenTrackSchema.optional(),
  zenVolume: z.number().min(0).max(1).optional(),
  zenStrategy: ZenStrategySchema.optional(),
  dailyGoalPomodoros: z.number().int().min(1).max(24).optional(),
  autoStartBreaks: z.boolean().optional(),
  autoStartPomodoros: z.boolean().optional(),
  autoStart: z.boolean().optional(),
  soundEnabled: z.boolean().optional(),
  notificationsEnabled: z.boolean().optional(),
  zenModeEnabled: z.boolean().optional(),
  presets: z.array(PresetSchema).max(500).optional(),
  // v7: focus features, sound mixer, onboarding.
  zenLayers: ZenLayersSchema.optional(),
  overflowEnabled: z.boolean().optional(),
  commitmentMode: z.boolean().optional(),
  breakCoachingEnabled: z.boolean().optional(),
  tickingEnabled: z.boolean().optional(),
  onboarded: z.boolean().optional(),
});

export const BackupFileSchema = z.object({
  timeStore: TimeStoreSchema,
  taskStore: TaskStoreSchema,
  settingsStore: SettingsStoreSchema.optional(),
  timestamp: z.number().optional(),
  version: z.number().optional(),
});

export const SettingsFileSchema = z.object({
  type: z.literal('pomozen_settings'),
  durations: DurationsSchema,
  themeColors: ThemeColorsSchema,
  zenTrack: ZenTrackSchema,
  zenVolume: z.number().min(0).max(1),
  zenStrategy: ZenStrategySchema,
  dailyGoalPomodoros: z.number().int().min(1).max(24).optional(),
  autoStartBreaks: z.boolean().optional(),
  autoStartPomodoros: z.boolean().optional(),
  presets: z.array(PresetSchema).max(500),
});
