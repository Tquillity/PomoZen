import { GUIDED_CLIP_TEXT, GUIDED_ROUTINES } from './guidedRoutines';
import type { GuidedClip, GuidedRoutine } from './guidedRoutines';
/**
 * Guided breathing patterns. Each pattern is a list of phases; a phase points
 * at a voice clip, so adding a technique only needs a new entry here (and its
 * clips in `src/assets/breath/<voice>/`).
 */

export type BreathVoice = 'female' | 'male';

export const BREATH_VOICES: readonly { id: BreathVoice; label: string }[] = [
  { id: 'female', label: 'Female, calm and warm' },
  { id: 'male', label: 'Male, deep and steady' },
];

export const DEFAULT_BREATH_VOICE: BreathVoice = 'female';

/** Everything a voice can say. Text is used for generation and the system-voice fallback. */
export const BREATH_CLIP_TEXT = {
  'breathe-in': 'Breathe in.',
  hold: 'Hold.',
  'breathe-out': 'Breathe out.',
  finish: 'Well done. Let your breath return to normal.',

  'box-intro': "Let's begin box breathing. Sit comfortably, and relax your shoulders.",
  '478-intro':
    "Let's begin four seven eight breathing. Breathe in through your nose for four, hold for seven, and breathe out through your mouth for eight.",
  'sigh-intro':
    "Let's do the physiological sigh. Two breaths in through the nose, one on top of the other, then a long, slow breath out.",
  'coherent-intro':
    "Let's begin coherent breathing. Slow, smooth breaths, in and out through the nose, with no pauses.",
  'exhale-intro': "Let's breathe with a longer exhale. Every breath out is twice as long as the breath in.",
  'energize-intro':
    "Let's wake up with energizing breath. Quick, strong breaths through the nose, then a calm rest. Stop if you feel dizzy.",
  'nostril-intro':
    "Let's begin alternate nostril breathing. Use your thumb and ring finger to gently close one nostril at a time.",
  'triangle-intro': "Let's begin triangle breathing. Breathe in, hold, and breathe out, for four counts each.",
  'bee-intro':
    "Let's begin humming bee breath. Close your eyes, breathe in through your nose, and hum softly as you breathe out.",

  'out-mouth': 'Breathe out slowly through your mouth.',
  'top-up': 'And a little more.',
  'long-out': 'Long, slow breath out.',
  'out-slow': 'Breathe out slowly.',
  'in-quick': 'In.',
  'out-quick': 'Out.',
  recover: 'Now breathe normally, and rest.',
  'in-left': 'Breathe in through the left nostril.',
  'out-right': 'Breathe out through the right.',
  'in-right': 'Breathe in through the right.',
  'out-left': 'Breathe out through the left.',
  'hum-out': 'Breathe out with a gentle hum.',
} as const;

export type BreathClip = keyof typeof BREATH_CLIP_TEXT;

export const BREATH_CLIPS = Object.keys(BREATH_CLIP_TEXT) as BreathClip[];

/** Any bundled voice clip: breathing or guided routines. */
export type VoiceClip = BreathClip | GuidedClip;

export const VOICE_CLIP_TEXT: Record<VoiceClip, string> = { ...BREATH_CLIP_TEXT, ...GUIDED_CLIP_TEXT };

export const VOICE_CLIPS = Object.keys(VOICE_CLIP_TEXT) as VoiceClip[];

/** How the visual guide moves during a phase. */
export type BreathMotion = 'expand' | 'contract' | 'still';

/** A clip played inside a phase: `at` is a fraction (0..1) of the phase, or negative seconds before its end. */
export interface PhaseCue {
  at: number;
  clip: VoiceClip;
}

export interface BreathPhase {
  label: string;
  seconds: number;
  /** Spoken as the phase starts; null for a silent phase. */
  clip: VoiceClip | null;
  motion: BreathMotion;
  /** Extra clips inside the phase (e.g. "Halfway"). */
  cues?: readonly PhaseCue[];
  /** Shows a ring that empties over the phase. */
  timer?: boolean;
  /** Circle size at the end of the phase (0.5 empty ... 1 full). Defaults by motion. */
  scale?: number;
  /** Not changed by the pace (e.g. quick energizing breaths stay quick). */
  fixed?: boolean;
}

export const ORB_EMPTY = 0.5;
export const ORB_FULL = 1;

/** Target circle size for a phase, or null to hold the current size. */
export const orbScaleFor = (phase: BreathPhase): number | null =>
  phase.scale ?? (phase.motion === 'expand' ? ORB_FULL : phase.motion === 'contract' ? ORB_EMPTY : null);

export type BreathPatternId =
  | 'box'
  | '478'
  | 'sigh'
  | 'coherent'
  | 'exhale'
  | 'energize'
  | 'nostril'
  | 'triangle'
  | 'bee';

export interface BreathPattern {
  id: string;
  name: string;
  /** One line on what it is good for. */
  summary: string;
  intro: VoiceClip;
  /** Spoken at the end (default: the breathing "finish"). */
  outro?: VoiceClip;
  /** Play this many rounds regardless of the chosen minutes (guided routines play once). */
  fixedRounds?: number;
  /** Seconds reserved for the intro when its clip length is unknown. */
  introSeconds: number;
  phases: readonly BreathPhase[];
  /** Plain-text instructions for screen readers and reduced motion. */
  instructions: string;
}

const phase = (label: string, seconds: number, clip: BreathClip, motion: BreathMotion): BreathPhase => ({
  label,
  seconds,
  clip,
  motion,
});

const IN = (seconds: number) => phase('Breathe in', seconds, 'breathe-in', 'expand');
const HOLD = (seconds: number) => phase('Hold', seconds, 'hold', 'still');
const OUT = (seconds: number) => phase('Breathe out', seconds, 'breathe-out', 'contract');

const quickPair = [
  { ...phase('In', 1.5, 'in-quick', 'expand'), scale: 0.85, fixed: true },
  { ...phase('Out', 1.5, 'out-quick', 'contract'), scale: 0.6, fixed: true },
];

export const BREATH_PATTERNS: readonly (BreathPattern & { id: BreathPatternId })[] = [
  {
    id: 'box',
    name: 'Box breathing',
    summary: 'Steady and calm. 4 in, 4 hold, 4 out, 4 hold.',
    intro: 'box-intro',
    introSeconds: 6,
    phases: [IN(4), HOLD(4), OUT(4), HOLD(4)],
    instructions: 'Breathe in for 4 seconds, hold for 4, breathe out for 4, hold for 4, and repeat.',
  },
  {
    id: '478',
    name: '4-7-8 breathing',
    summary: 'Deep relaxation. 4 in, 7 hold, 8 out.',
    intro: '478-intro',
    introSeconds: 10,
    phases: [IN(4), HOLD(7), phase('Breathe out', 8, 'out-mouth', 'contract')],
    instructions: 'Breathe in through your nose for 4 seconds, hold for 7, breathe out through your mouth for 8.',
  },
  {
    id: 'sigh',
    name: 'Physiological sigh',
    summary: 'The fastest way to calm down. Double inhale, long exhale.',
    intro: 'sigh-intro',
    introSeconds: 9,
    // The first inhale fills most of the circle, the top-up fills the rest.
    phases: [
      { ...IN(3), scale: 0.85 },
      phase('Top up', 2.5, 'top-up', 'expand'),
      phase('Long breath out', 7, 'long-out', 'contract'),
    ],
    instructions: 'Breathe in through the nose, take a second short breath on top, then breathe out slowly through the mouth.',
  },
  {
    id: 'coherent',
    name: 'Coherent breathing',
    summary: 'Balance and focus. About six breaths a minute.',
    intro: 'coherent-intro',
    introSeconds: 7,
    phases: [IN(5), OUT(5)],
    instructions: 'Breathe in for 5 seconds and out for 5 seconds through the nose, with no pauses.',
  },
  {
    id: 'exhale',
    name: 'Longer exhale',
    summary: 'Wind down stress. 4 in, 8 out.',
    intro: 'exhale-intro',
    introSeconds: 7,
    phases: [IN(4), phase('Breathe out', 8, 'out-slow', 'contract')],
    instructions: 'Breathe in for 4 seconds and breathe out slowly for 8.',
  },
  {
    id: 'energize',
    name: 'Energizing breath',
    summary: 'Wake up after a slump. Quick breaths, then rest.',
    intro: 'energize-intro',
    introSeconds: 9,
    phases: [
      ...quickPair,
      ...quickPair,
      ...quickPair,
      ...quickPair,
      ...quickPair,
      ...quickPair,
      ...quickPair,
      ...quickPair,
      phase('Breathe normally', 10, 'recover', 'still'),
    ],
    instructions:
      'Take eight quick, strong breaths in and out through the nose, then rest for 10 seconds with normal breathing. Stop if you feel dizzy.',
  },
  {
    id: 'nostril',
    name: 'Alternate nostril',
    summary: 'Calm and balanced. Breathe through one nostril at a time.',
    intro: 'nostril-intro',
    introSeconds: 8,
    phases: [
      phase('In through the left', 5, 'in-left', 'expand'),
      phase('Out through the right', 5, 'out-right', 'contract'),
      phase('In through the right', 5, 'in-right', 'expand'),
      phase('Out through the left', 5, 'out-left', 'contract'),
    ],
    instructions:
      'Close the right nostril and breathe in through the left. Switch and breathe out through the right. Breathe in through the right, switch, and breathe out through the left.',
  },
  {
    id: 'triangle',
    name: 'Triangle breathing',
    summary: 'A gentle start. 4 in, 4 hold, 4 out.',
    intro: 'triangle-intro',
    introSeconds: 7,
    phases: [IN(4), HOLD(4), OUT(4)],
    instructions: 'Breathe in for 4 seconds, hold for 4, breathe out for 4, and repeat.',
  },
  {
    id: 'bee',
    name: 'Humming bee breath',
    summary: 'Soothing hum that quiets a busy mind.',
    intro: 'bee-intro',
    introSeconds: 8,
    phases: [IN(4), phase('Hum out', 8, 'hum-out', 'contract')],
    instructions: 'Breathe in through your nose for 4 seconds, then hum softly with your mouth closed as you breathe out for 8.',
  },
];

/** A guided routine as a pattern that plays once, so it runs on the same player. */
export const routineAsPattern = (routine: GuidedRoutine): BreathPattern => ({
  id: routine.id,
  name: routine.name,
  summary: routine.paceHint,
  intro: routine.intro,
  introSeconds: routine.introSeconds,
  outro: routine.outro,
  fixedRounds: 1,
  phases: routine.setupSeconds
    ? [
        {
          label: 'Get into position',
          seconds: routine.setupSeconds,
          clip: null,
          // Reps that start by lowering need a full circle to shrink from.
          motion: routine.steps[0]?.motion === 'contract' ? 'expand' : 'still',
          fixed: true,
          timer: true,
        },
        ...routine.steps,
      ]
    : routine.steps,
  instructions: `${routine.name}. ${VOICE_CLIP_TEXT[routine.intro]}`,
});

export const ROUTINE_PATTERNS: readonly BreathPattern[] = GUIDED_ROUTINES.map(routineAsPattern);

export const DEFAULT_BREATH_PATTERN: BreathPatternId = 'box';

export const BREATH_PATTERN_IDS = BREATH_PATTERNS.map((p) => p.id);

export const getBreathPattern = (id: BreathPatternId): BreathPattern & { id: BreathPatternId } =>
  BREATH_PATTERNS.find((p) => p.id === id) ?? BREATH_PATTERNS[0];

/** Clips a pattern needs: its intro, its phases and the shared finish. */
export const outroOf = (pattern: BreathPattern): VoiceClip => pattern.outro ?? 'finish';

export const clipsForPattern = (pattern: BreathPattern): VoiceClip[] => [
  ...new Set<VoiceClip>([
    pattern.intro,
    ...pattern.phases.flatMap((p) => [...(p.clip ? [p.clip] : []), ...(p.cues ?? []).map((c) => c.clip)]),
    outroOf(pattern),
  ]),
];

/** Pace multipliers for phase lengths; ratios between phases stay the same. */
export const BREATH_PACES = [
  { value: 0.75, label: 'Fastest' },
  { value: 0.875, label: 'Faster' },
  { value: 1, label: 'Normal' },
  { value: 1.25, label: 'Slower' },
  { value: 1.5, label: 'Slowest' },
] as const;

export const DEFAULT_BREATH_PACE = 1;

/** The same pace values, named for routines where pace changes how long steps last. */
export const LENGTH_PACES = [
  { value: 0.75, label: 'Shortest' },
  { value: 0.875, label: 'Shorter' },
  { value: 1, label: 'Normal' },
  { value: 1.25, label: 'Longer' },
  { value: 1.5, label: 'Longest' },
] as const;
export const MIN_BREATH_PACE = 0.75;
export const MAX_BREATH_PACE = 1.5;

/** Nearest offered pace, so a stored value always matches a visible choice. */
export const clampBreathPace = (value: number): number => {
  if (!Number.isFinite(value)) return DEFAULT_BREATH_PACE;
  return BREATH_PACES.reduce<number>(
    (best, option) => (Math.abs(option.value - value) < Math.abs(best - value) ? option.value : best),
    DEFAULT_BREATH_PACE
  );
};

/** Shortest phase allowed when the clip length is unknown (system voice). */
export const MIN_PHASE_SECONDS = 1;
/** Shortest silent phase. */
export const SILENT_MIN_SECONDS = 0.25;
/** Pause a phase must leave after its voice clip before the next cue. */
export const PHASE_GAP_SECONDS = 0.5;
/** How far a clip may run past the end of its own phase into a silent one (a count into the lift of a rep). */
export const CLIP_SPILL_SECONDS = 0.1;
/** Phase lengths are rounded to this step (1/8 s keeps neighbouring paces distinct). */
const PHASE_STEP = 8;
const roundPhase = (seconds: number) => Math.round(seconds * PHASE_STEP) / PHASE_STEP;
const ceilPhase = (seconds: number) => Math.ceil(seconds * PHASE_STEP - 1e-9) / PHASE_STEP;

/**
 * Seconds a phase's clip can play before the next voice starts: the phase
 * itself plus any silent phases after it (e.g. the "up" half of a rep after
 * the count). A phase with cues of its own only gets its own length.
 */
export const clipWindowSeconds = (phases: readonly BreathPhase[], index: number) => {
  let seconds = phases[index].seconds;
  if (phases[index].cues?.length) return seconds;
  for (let i = index + 1; i < phases.length && !phases[i].clip && !phases[i].cues?.length; i += 1) {
    seconds += phases[i].seconds;
  }
  return seconds;
};

/**
 * Applies a pace (see BREATH_PACES) to a pattern: every phase is scaled by
 * the same factor, rounded to an eighth of a second. Phases marked `fixed` keep
 * their length. A clip is never cut off by the next voice: if it needs
 * longer than its window (the phase plus the silent phases after it), its
 * phase is lengthened, so a slow voice stretches the step instead of
 * overlapping. `minSeconds` gives the clip length plus a pause.
 */
export const withPace = (
  pattern: BreathPattern,
  pace: number,
  minSeconds: (clip: VoiceClip) => number = () => MIN_PHASE_SECONDS
): BreathPattern => {
  const factor = clampBreathPace(pace);
  const phases: BreathPhase[] = pattern.phases.map((p) => ({
    ...p,
    seconds: Math.max(p.fixed ? p.seconds : roundPhase(p.seconds * factor), SILENT_MIN_SECONDS),
  }));
  phases.forEach((p, i) => {
    if (!p.clip) return;
    const needed = ceilPhase(minSeconds(p.clip));
    // The clip and its pause must fit before the next voice, and the clip may
    // only spill a little into the next (silent) phase's opposite motion.
    const deficit = Math.max(
      needed - clipWindowSeconds(phases, i),
      ceilPhase(needed - PHASE_GAP_SECONDS - CLIP_SPILL_SECONDS) - p.seconds
    );
    if (deficit > 0) phases[i] = { ...p, seconds: p.seconds + deficit };
  });
  return { ...pattern, phases };
};

const formatSeconds = (seconds: number) =>
  `${Number.isInteger(seconds) ? seconds : String(Math.round(seconds * 100) / 100)} s`;

const describePhases = (phases: readonly BreathPhase[]) =>
  phases.map((p) => `${p.label} ${formatSeconds(p.seconds)}`).join(' · ');

/**
 * One round as text, e.g. "Breathe in 4 s · Hold 7 s · Breathe out 8 s".
 * A repeated group at the start is collapsed: "(In 1.5 s · Out 1.5 s) ×10 · ...".
 */
export const describeRound = (pattern: BreathPattern) => {
  const phases = pattern.phases;
  const same = (a: BreathPhase, b: BreathPhase) => a.label === b.label && a.seconds === b.seconds;
  for (let size = 1; size <= phases.length / 2; size += 1) {
    let reps = 1;
    while (
      (reps + 1) * size <= phases.length &&
      phases.slice(reps * size, (reps + 1) * size).every((p, i) => same(p, phases[i]))
    ) {
      reps += 1;
    }
    if (reps >= 3) {
      const unit = describePhases(phases.slice(0, size));
      const rest = describePhases(phases.slice(reps * size));
      return `${size > 1 ? `(${unit})` : unit} ×${reps}${rest ? ` · ${rest}` : ''}`;
    }
  }
  return describePhases(phases);
};

export const BREATH_MINUTE_OPTIONS = [1, 2, 3, 4, 5] as const;
export const DEFAULT_BREATH_MINUTES = 1;

export const clampBreathMinutes = (value: number) =>
  Number.isFinite(value) ? Math.min(5, Math.max(1, Math.round(value))) : DEFAULT_BREATH_MINUTES;

export const cycleSeconds = (pattern: BreathPattern) =>
  pattern.phases.reduce((total, p) => total + p.seconds, 0);

/** Whole rounds closest to the chosen length (box: 1 min = 4 rounds). */
export const roundsFor = (pattern: BreathPattern, minutes: number) =>
  pattern.fixedRounds ??
  Math.max(1, Math.round((clampBreathMinutes(minutes) * 60) / cycleSeconds(pattern)));

export interface BreathEvent {
  /** Seconds from the start of the session. */
  at: number;
  clip: VoiceClip | null;
  /** Text shown and spoken. */
  text: string;
  /** 'cue' events are spoken only; they don't change the visual step. */
  kind: 'intro' | 'phase' | 'cue' | 'outro';
  /** Present for phase events. */
  phase?: BreathPhase;
  /** 1-based round number for phase events. */
  round?: number;
}

export interface BreathSchedule {
  events: BreathEvent[];
  rounds: number;
  /** Seconds until the outro starts (end of the last phase). */
  totalSeconds: number;
}

/** Every cue of a session, in order, with its start time. */
export const buildBreathSchedule = (
  pattern: BreathPattern,
  minutes: number,
  introSeconds = pattern.introSeconds
): BreathSchedule => {
  const rounds = roundsFor(pattern, minutes);
  const events: BreathEvent[] = [
    { at: 0, clip: pattern.intro, text: VOICE_CLIP_TEXT[pattern.intro], kind: 'intro' },
  ];
  let at = introSeconds;
  for (let round = 1; round <= rounds; round += 1) {
    for (const p of pattern.phases) {
      events.push({ at, clip: p.clip, text: p.label, kind: 'phase', phase: p, round });
      (p.cues ?? []).forEach((cue) => {
        const offset = cue.at >= 0 ? cue.at * p.seconds : p.seconds + cue.at;
        if (offset > 0 && offset < p.seconds) {
          events.push({ at: at + offset, clip: cue.clip, text: VOICE_CLIP_TEXT[cue.clip], kind: 'cue', round });
        }
      });
      at += p.seconds;
    }
  }
  const outro = outroOf(pattern);
  events.push({ at, clip: outro, text: VOICE_CLIP_TEXT[outro], kind: 'outro' });
  events.sort((a, b) => a.at - b.at);
  return { events, rounds, totalSeconds: at };
};

/** Pause after the intro clip before the first cue. */
export const INTRO_GAP_SECONDS = 1.2;

/** Rough length of text read by the system voice (no clip to measure). */
const spokenSeconds = (text: string) => text.split(/\s+/).length / 2.2 + 1;

/**
 * The exact session that will play: the pace applied, every phase at least
 * its clip plus a pause, and the intro long enough for its clip. Pass the clip
 * lengths of the recorded voice, or `undefined` when the system voice (or no
 * voice) is used. The setup screen and the player both use this.
 */
export const planSession = (
  pattern: BreathPattern,
  minutes: number,
  pace: number,
  clipSeconds: (clip: VoiceClip) => number | undefined
): BreathSchedule & { paced: BreathPattern } => {
  const intro = clipSeconds(pattern.intro);
  const introSeconds =
    intro !== undefined
      ? Math.max(pattern.introSeconds, intro + INTRO_GAP_SECONDS)
      : Math.max(pattern.introSeconds, spokenSeconds(VOICE_CLIP_TEXT[pattern.intro]));
  const paced = withPace(pattern, pace, (clip) => {
    const seconds = clipSeconds(clip);
    return seconds !== undefined ? seconds + PHASE_GAP_SECONDS : MIN_PHASE_SECONDS;
  });
  return { ...buildBreathSchedule(paced, minutes, introSeconds), paced };
};

/** "1 min" / "5 min 20 s" for a length in seconds. */
export const formatBreathLength = (seconds: number) => {
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m === 0) return `${s} s`;
  return s === 0 ? `${m} min` : `${m} min ${s} s`;
};
