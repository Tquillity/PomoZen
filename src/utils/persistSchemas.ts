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
import { GUIDED_ROUTINE_IDS } from './guidedRoutines';
import type { GuidedRoutineId } from './guidedRoutines';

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
  plannedFor: HistoryDateKeySchema.optional(),
  carriedOver: z.boolean().optional(),
  archived: z.boolean().optional(),
  tagIds: z.array(z.string().min(1).max(100)).max(50).optional(),
});

export const TaskStoreSchema = z.object({
  tasks: z.array(TaskSchema).max(100_000),
  activeTaskId: z.string().nullable().optional(),
});

export const INTENTION_MAX_LENGTH = 140;

export const IntentionStoreSchema = z.object({
  draft: z.string().max(INTENTION_MAX_LENGTH).optional(),
  currentIntention: z.string().max(INTENTION_MAX_LENGTH).nullable().optional(),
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

/** Break ideas and guided breathing (added in 1.6.0; optional for older files). */
export const BreakCategorySchema = z.enum([
  'random',
  'calisthenics',
  'mobility',
  'breathwork',
  'mindfulness',
  'eyes',
  'walk',
  'refresh',
  'chores',
]);
export const BreathPatternSchema = z.enum(['box', '478', 'sigh', 'coherent', 'exhale', 'energize', 'nostril', 'triangle', 'bee']);
export const GuidedRoutineSchema = z.enum(GUIDED_ROUTINE_IDS as [GuidedRoutineId, ...GuidedRoutineId[]]);

/**
 * Drops keys that are not in `keys` before validating a per-pattern map, so a
 * backup from a newer (or older) version with one unknown technique id is not
 * rejected as a whole.
 */
/** Longest session the log accepts (one week). Records are clamped to it when written. */
export const MAX_SESSION_DURATION_SEC = 7 * 24 * 3600;

const onlyKnownKeys = (keys: readonly string[]) => (value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).filter(([key]) => keys.includes(key)))
    : value;
export const BreathVoiceSchema = z.enum(['female', 'male']);
export const BreathBackgroundSchema = z.union([z.enum(['none', 'pad']), ZenTrackSchema]);

const BreakIdeaSettingsShape = {
  breakIdeaCategory: BreakCategorySchema.optional(),
  breathMinutes: z.number().int().min(1).max(5).optional(),
  breathVoiceEnabled: z.boolean().optional(),
  breathVoice: BreathVoiceSchema.optional(),
  breathPattern: BreathPatternSchema.optional(),
  breathBackground: BreathBackgroundSchema.optional(),
  breathPace: z.preprocess(
    onlyKnownKeys(BreathPatternSchema.options),
    z.partialRecord(BreathPatternSchema, z.number().min(0.75).max(1.5)),
  ).optional(),
  routinePace: z.preprocess(
    onlyKnownKeys(GuidedRoutineSchema.options),
    z.partialRecord(GuidedRoutineSchema, z.number().min(0.75).max(1.5)),
  ).optional(),
};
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
    longBreakInterval: z.number().int().min(2).max(8).optional(),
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
  ...BreakIdeaSettingsShape,
  tickingEnabled: z.boolean().optional(),
  onboarded: z.boolean().optional(),
  longBreakInterval: z.number().int().min(2).max(8).optional(),
  intentionPromptEnabled: z.boolean().optional(),
  backupReminderEnabled: z.boolean().optional(),
});

/** Upper bound for stored sessions; see SESSION_MAX_RECORDS in useSessionStore. */
export const SESSION_SCHEMA_MAX = 100_000;

export const SessionOutcomeSchema = z.enum(['completed', 'abandoned', 'skipped']);
export const SessionRatingSchema = z.enum(['focused', 'so-so', 'distracted']);

export const SessionRecordSchema = z.object({
  id: z.string().min(1).max(100),
  start: z.number().int().min(0),
  end: z.number().int().min(0),
  mode: TimerModeSchema,
  durationSec: z.number().int().min(0).max(MAX_SESSION_DURATION_SEC),
  outcome: SessionOutcomeSchema,
  taskId: z.string().max(100).optional(),
  taskTitle: z.string().max(1000).optional(),
  tagIds: z.array(z.string().min(1).max(100)).max(50).optional(),
  rating: SessionRatingSchema.optional(),
  note: z.string().max(2000).optional(),
  manual: z.boolean().optional(),
});

/** The session in progress (not yet logged). */
export const InProgressSessionSchema = z.object({
  mode: TimerModeSchema,
  startedAt: z.number().int().min(0),
  accumulatedMs: z.number().int().min(0),
  runningSince: z.number().int().min(0).nullable(),
});

export const SessionStoreSchema = z.object({
  sessions: z.array(SessionRecordSchema).max(SESSION_SCHEMA_MAX),
  current: InProgressSessionSchema.nullable().optional(),
  reflectionPromptEnabled: z.boolean().optional(),
});

export const TagColorSchema = z.enum(['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink']);

export const TagSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(100),
  color: TagColorSchema,
});

export const TagStoreSchema = z.object({
  tags: z.array(TagSchema).max(500),
});

export const BackupFileSchema = z.object({
  timeStore: TimeStoreSchema,
  taskStore: TaskStoreSchema,
  settingsStore: SettingsStoreSchema.optional(),
  /** Added in backup version 4. Older backups leave the current session log untouched. */
  sessionStore: SessionStoreSchema.optional(),
  /** Added in backup version 4. */
  tagStore: TagStoreSchema.optional(),
  /** Added later in version 4 (additive); older backups keep the current intention draft. */
  intentionStore: IntentionStoreSchema.optional(),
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
  // Added with the mixer / focus / planner features. Optional so older
  // settings files still import; missing fields keep the current value.
  zenLayers: ZenLayersSchema.optional(),
  soundEnabled: z.boolean().optional(),
  zenModeEnabled: z.boolean().optional(),
  overflowEnabled: z.boolean().optional(),
  commitmentMode: z.boolean().optional(),
  breakCoachingEnabled: z.boolean().optional(),
  ...BreakIdeaSettingsShape,
  tickingEnabled: z.boolean().optional(),
  longBreakInterval: z.number().int().min(2).max(8).optional(),
  intentionPromptEnabled: z.boolean().optional(),
  backupReminderEnabled: z.boolean().optional(),
  reflectionPromptEnabled: z.boolean().optional(),
});

/** Saved drag offset (px) of one movable layout block. */
const LayoutOffsetSchema = z.object({
  x: z.number().finite().min(-5000).max(5000),
  y: z.number().finite().min(-5000).max(5000),
});

export const LayoutStoreSchema = z.object({
  locked: z.boolean().optional(),
  goalDocked: z.boolean().optional(),
  // partialRecord: z.record with enum keys would require every block to have an offset.
  offsets: z.partialRecord(z.enum(['header', 'left', 'center', 'right', 'breakIdea']), LayoutOffsetSchema).optional(),
});
