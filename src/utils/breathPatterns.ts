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

/** How the visual guide moves during a phase. */
export type BreathMotion = 'expand' | 'contract' | 'still';

export interface BreathPhase {
  label: string;
  seconds: number;
  clip: BreathClip;
  motion: BreathMotion;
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
  id: BreathPatternId;
  name: string;
  /** One line on what it is good for. */
  summary: string;
  intro: BreathClip;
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

export const BREATH_PATTERNS: readonly BreathPattern[] = [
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

export const DEFAULT_BREATH_PATTERN: BreathPatternId = 'box';

export const BREATH_PATTERN_IDS = BREATH_PATTERNS.map((p) => p.id);

export const getBreathPattern = (id: BreathPatternId): BreathPattern =>
  BREATH_PATTERNS.find((p) => p.id === id) ?? BREATH_PATTERNS[0];

/** Clips a pattern needs: its intro, its phases and the shared finish. */
export const clipsForPattern = (pattern: BreathPattern): BreathClip[] => [
  ...new Set<BreathClip>([pattern.intro, ...pattern.phases.map((p) => p.clip), 'finish']),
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
/** Pause a phase must leave after its voice clip before the next cue. */
export const PHASE_GAP_SECONDS = 0.5;

/**
 * The pattern at a pace. Each phase is scaled and rounded to a quarter second,
 * but never made shorter than `minSeconds(clip)` (the clip plus a pause), so
 * the voice always finishes before the next cue.
 */
export const withPace = (
  pattern: BreathPattern,
  pace: number,
  minSeconds: (clip: BreathClip) => number = () => MIN_PHASE_SECONDS
): BreathPattern => {
  const factor = clampBreathPace(pace);
  return {
    ...pattern,
    phases: pattern.phases.map((p) => ({
      ...p,
      seconds: Math.max(
        p.fixed ? p.seconds : Math.round(p.seconds * factor * 4) / 4,
        Math.ceil(minSeconds(p.clip) * 4) / 4
      ),
    })),
  };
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
  Math.max(1, Math.round((clampBreathMinutes(minutes) * 60) / cycleSeconds(pattern)));

export interface BreathEvent {
  /** Seconds from the start of the session. */
  at: number;
  clip: BreathClip;
  /** Text shown and spoken. */
  text: string;
  kind: 'intro' | 'phase' | 'outro';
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
    { at: 0, clip: pattern.intro, text: BREATH_CLIP_TEXT[pattern.intro], kind: 'intro' },
  ];
  let at = introSeconds;
  for (let round = 1; round <= rounds; round += 1) {
    for (const p of pattern.phases) {
      events.push({ at, clip: p.clip, text: p.label, kind: 'phase', phase: p, round });
      at += p.seconds;
    }
  }
  events.push({ at, clip: 'finish', text: BREATH_CLIP_TEXT.finish, kind: 'outro' });
  return { events, rounds, totalSeconds: at };
};

/** "1 min" / "5 min 20 s" for a length in seconds. */
export const formatBreathLength = (seconds: number) => {
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m === 0) return `${s} s`;
  return s === 0 ? `${m} min` : `${m} min ${s} s`;
};
