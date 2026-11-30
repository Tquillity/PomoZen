/**
 * Voice-guided routines for break ideas (exercises, stretches, eye care and
 * mindfulness). A routine plays once: an intro, then timed steps, then an
 * outro. Steps use the same phase model as breathing, so the circle, the
 * voice and the pace work exactly the same way.
 */
import type { BreathMotion } from './breathPatterns';

/** Everything the routines say. Text is used for generation and the system-voice fallback. */
export const GUIDED_CLIP_TEXT = {
  // Counting (reps and countdowns)
  n1: 'One.',
  n2: 'Two.',
  n3: 'Three.',
  n4: 'Four.',
  n5: 'Five.',
  n6: 'Six.',
  n7: 'Seven.',
  n8: 'Eight.',
  n9: 'Nine.',
  n10: 'Ten.',
  n11: 'Eleven.',
  n12: 'Twelve.',
  n13: 'Thirteen.',
  n14: 'Fourteen.',
  n15: 'Fifteen.',
  n16: 'Sixteen.',
  n17: 'Seventeen.',
  n18: 'Eighteen.',
  n19: 'Nineteen.',
  n20: 'Twenty.',

  // Shared cues
  go: 'Go.',
  rest: 'Rest.',
  'next-set': 'Next set.',
  'last-set': 'Last set.',
  halfway: 'Halfway.',
  'five-left': 'Five more seconds.',
  release: 'And release.',
  'switch-sides': 'Switch sides.',
  'right-side': 'Right side.',
  'left-side': 'Left side.',
  'other-way': 'Now the other way.',
  'close-eyes': 'Close your eyes.',
  'open-eyes': 'Gently open your eyes.',
  'great-work': 'Great work. Shake it out, and take a deep breath.',
  'stretch-finish': 'Nicely done. Notice how that feels.',
  'eyes-finish': 'Well done. Your eyes are ready for the next session.',
  'mind-finish': 'Slowly bring your attention back to the room. Well done.',

  // Calisthenics intros
  'squats-intro':
    'Bodyweight squats. Feet shoulder width apart, toes turned out a little. Sit back and down, chest up, knees over your toes. Two sets of twelve. Squat down on each count.',
  'pushups-intro':
    'Push-ups. Hands just wider than your shoulders, body in one straight line. Lower your chest, elbows at about forty-five degrees. Use the desk or your knees to make it easier. Two sets of ten.',
  'situps-intro':
    'Sit-ups. Lie on your back, knees bent, feet flat. Arms crossed on your chest. Curl up slowly, breathe out on the way up, and never pull on your neck. Two sets of twelve.',
  'plank-intro':
    'Forearm plank. Elbows under your shoulders, body straight from head to heels. Squeeze your glutes, and keep breathing. Two holds of thirty seconds. Get into position.',
  'lunges-intro':
    'Reverse lunges. Step one foot back and lower until both knees are near ninety degrees. Front knee over the ankle, torso upright. Eight on each leg. Hold the desk if you need balance.',
  'bridges-intro':
    'Glute bridges. Lie on your back, knees bent, feet hip width apart. Press through your heels and lift your hips. Squeeze at the top, then lower slowly. Two sets of fifteen.',
  'calves-intro':
    'Calf raises. Stand tall with your hands on the desk. Rise onto the balls of your feet, pause at the top, and lower slowly. Two sets of twenty.',
  'wallsit-intro':
    'Wall sit. Back flat against the wall. Slide down until your thighs are nearly parallel to the floor, knees above your ankles. Two holds of thirty seconds. Get into position.',
  'dips-intro':
    'Chair dips. Use a sturdy chair without wheels. Hands on the edge beside your hips. Lower until your elbows are near ninety degrees, then press up. Two sets of ten.',
  'jacks-intro':
    'Jumping jacks. Land softly on the balls of your feet. For a quiet version, step one foot out at a time. Three rounds of thirty seconds.',
  'circuit-intro':
    'Mini circuit. Ten squats, eight push-ups, and a twenty second plank, then a short rest. Three rounds. Move with control, form before speed.',
  'cue-squats': 'Squats.',
  'cue-pushups': 'Push-ups.',
  'cue-plank': 'Plank.',

  // Desk stretch intros and steps
  'neck-intro':
    'Neck release. Sit tall. Drop your ear toward your shoulder, and rest your hand lightly on your head. Reach the other hand toward the floor. Never pull.',
  'chin-intro':
    'Chin tucks. Look straight ahead, shoulders relaxed. On each count, glide your chin straight back into a double chin, hold, and release. Ten slow reps.',
  'shoulders-intro': 'Shoulder rolls and reach. Sit or stand tall, and let your arms hang loose.',
  'roll-back': 'Roll your shoulders backward. Big, slow circles.',
  'roll-forward': 'Now roll them forward.',
  'reach-up': 'Interlace your fingers and reach up high, palms to the ceiling.',
  'lean-left': 'Lean gently to the left.',
  'lean-right': 'And to the right.',
  'arms-down': 'Let your arms float slowly down.',
  'chest-intro':
    'Doorway chest opener. Forearms on the door frame, elbows at shoulder height. Step one foot through until you feel a stretch across your chest. Ribs down, neck long. Two holds.',
  'twist-intro':
    'Seated spinal twist. Sit tall with your feet flat. Breathe in to lengthen, breathe out and turn, holding the backrest lightly. Turn from your middle, not your neck.',
  'hip-intro':
    'Hip flexor stretch. Half kneel on a cushion. Tuck your pelvis under, squeeze the glute of the back leg, and shift forward until you feel the front of the hip.',
  'wrist-intro': 'Wrist and forearm stretch. Hold one arm straight out in front of you.',
  'palm-up': 'Palm up. Gently pull the fingers down with your other hand.',
  'palm-down': 'Palm down. Gently pull the back of the hand toward you.',
  'wrist-circles': 'Now slow wrist circles, both hands.',
  'hamstring-intro':
    'Standing hamstring stretch. Heel on a low step, leg straight. Hinge forward from the hips with a flat back. Stop at a gentle pull. Never bounce.',
  'catcow-intro':
    'Cat cow. Hands under your shoulders, knees under your hips. Move slowly with your breath. Ten rounds.',
  cow: 'Breathe in. Drop the belly, lift the chest.',
  cat: 'Breathe out. Round the back, tuck the chin.',

  // Eye care
  '202020-intro':
    'Rest your eyes. Find something about six meters away, like a window or the far wall. Look at it for twenty seconds, and let your focus soften.',
  'palming-intro':
    'Palming. Rub your palms together until they feel warm. Then cup them over your closed eyes, without pressing. Breathe slowly, and enjoy the dark.',
  'blink-intro': 'Blink reset. We blink far less at a screen. Blink fully and slowly with each count.',
  blink: 'Blink.',
  'focus-intro':
    'Near and far focus. Hold your thumb about twenty-five centimeters from your face. Switch your focus between your thumb and something across the room.',
  near: 'Near.',
  far: 'Far.',
  'circles-intro': 'Eye circles. Keep your head still, and trace a slow, large circle with your eyes.',
  up: 'Up.',
  right: 'Right.',
  down: 'Down.',
  left: 'Left.',

  // Mindfulness
  'ground-intro':
    'Five four three two one grounding. This brings your attention out of your head, and into the room around you.',
  'see-5': 'Name five things you can see.',
  'feel-4': 'Four things you can feel.',
  'hear-3': 'Three things you can hear.',
  'smell-2': 'Two things you can smell.',
  'taste-1': 'And one thing you can taste.',
  'scan-intro':
    'Quick body scan. Sit comfortably, and close your eyes. Move your attention slowly through your body. Wherever you find tension, breathe out, and soften it.',
  'scan-head': 'Start at the top of your head, and your forehead.',
  'scan-face': 'Your eyes, your cheeks, and your jaw. Let the jaw go loose.',
  'scan-shoulders': 'Your neck and shoulders. Let them drop.',
  'scan-arms': 'Your arms, all the way down to your hands.',
  'scan-chest': 'Your chest and your belly, rising and falling.',
  'scan-legs': 'Your hips, your legs, and your feet on the floor.',
  'minute-intro':
    'One mindful minute. Close your eyes, and count each breath out, from one to ten. If you lose count, just start again at one.',
  'minute-mid': 'If your mind has wandered, gently come back to your breath.',
  'kind-intro': 'Kind wishes. Sit comfortably, and close your eyes. Repeat each wish silently, and let it land.',
  'kind-self': 'May I be well. May I be at ease.',
  'kind-loved': 'Now picture someone you love. May you be well. May you be at ease.',
  'kind-difficult': 'Now someone you find difficult. May you be well. May you be at ease.',
  'kind-all': 'And everyone, everywhere. May we all be well.',
  'tea-intro': 'Mindful tea or coffee. Put the screen aside, and hold your cup in both hands.',
  'tea-warmth': 'Notice the warmth of the cup in your hands.',
  'tea-smell': 'Bring it close, and smell it before you sip.',
  'tea-sip': 'Take a slow sip. Notice the taste, and the warmth.',
  'tea-again': 'Keep sipping slowly, with your full attention.',
  'good-intro': 'Three good things. Think of three things that went well today, however small.',
  'good-1': 'The first good thing. What was it, and why did it happen?',
  'good-2': 'The second good thing.',
  'good-3': 'And the third.',
} as const;

export type GuidedClip = keyof typeof GUIDED_CLIP_TEXT;

export const GUIDED_CLIPS = Object.keys(GUIDED_CLIP_TEXT) as GuidedClip[];

/** A clip played inside a step: `at` is a fraction (0..1) of the step, or negative seconds before its end. */
export interface GuidedCue {
  at: number;
  clip: GuidedClip;
}

export interface GuidedStep {
  label: string;
  seconds: number;
  clip: GuidedClip | null;
  motion: BreathMotion;
  scale?: number;
  /** Not changed by the pace. */
  fixed?: boolean;
  cues?: readonly GuidedCue[];
  /** Shows a ring that empties over the step (holds, stretches, pauses). */
  timer?: boolean;
}

export type GuidedRoutineId =
  | 'squats'
  | 'pushups'
  | 'situps'
  | 'plank'
  | 'lunges'
  | 'glute-bridge'
  | 'calf-raises'
  | 'wall-sit'
  | 'chair-dips'
  | 'jumping-jacks'
  | 'circuit'
  | 'neck-release'
  | 'chin-tucks'
  | 'shoulder-rolls'
  | 'chest-opener'
  | 'seated-twist'
  | 'hip-flexor'
  | 'wrist-care'
  | 'hamstring'
  | 'cat-cow'
  | 'eyes-20-20-20'
  | 'palming'
  | 'blink-reset'
  | 'focus-shift'
  | 'eye-circles'
  | 'grounding-54321'
  | 'body-scan'
  | 'mindful-minute'
  | 'loving-kindness'
  | 'mindful-sip'
  | 'gratitude';

export interface GuidedRoutine {
  /** Same id as the break idea it guides. */
  id: GuidedRoutineId;
  name: string;
  intro: GuidedClip;
  introSeconds: number;
  outro: GuidedClip;
  steps: readonly GuidedStep[];
  /** What the pace control changes, shown next to it. */
  paceHint: string;
  /**
   * What the pace control means: `tempo` (faster or slower movement),
   * `length` (shorter or longer steps) or `none` (the intro promises an
   * exact time, so there is no pace control).
   */
  paceKind: 'tempo' | 'length' | 'none';
  /** A silent, timed "Get into position" step after the intro, for routines that start on the floor or in a stance. */
  setupSeconds?: number;
}

const NUMBERS: readonly GuidedClip[] = [
  'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'n10',
  'n11', 'n12', 'n13', 'n14', 'n15', 'n16', 'n17', 'n18', 'n19', 'n20',
];

const step = (
  label: string,
  seconds: number,
  clip: GuidedClip | null,
  motion: BreathMotion = 'still',
  extra: Partial<GuidedStep> = {}
): GuidedStep => ({ label, seconds, clip, motion, ...extra });

/**
 * Counted reps: the number is spoken as the rep starts. The circle shrinks on
 * the lowering half and grows on the lifting half, so it shows the tempo.
 */
const reps = (
  count: number,
  secondsPerRep: number,
  firstMotion: 'contract' | 'expand' = 'contract',
  /** A silent pause between the halves ("squeeze at the top"). */
  pauseSeconds = 0
): GuidedStep[] => {
  const half = (secondsPerRep - pauseSeconds) / 2;
  const label = (i: number) => `Rep ${i + 1} of ${count}`;
  return Array.from({ length: count }, (_, i) => [
    step(label(i), half, NUMBERS[i], firstMotion),
    ...(pauseSeconds > 0 ? [step(label(i), pauseSeconds, null, 'still')] : []),
    step(label(i), half, null, firstMotion === 'contract' ? 'expand' : 'contract'),
  ]).flat();
};

/**
 * A timed hold with "Halfway" and "Five more seconds". `fixed` keeps the
 * length at every pace, for holds whose length the intro says out loud.
 */
const hold = (label: string, seconds: number, clip: GuidedClip | null = 'go', fixed = false): GuidedStep =>
  step(label, seconds, clip, 'still', {
    timer: true,
    fixed,
    cues: seconds >= 20 ? [{ at: 0.5, clip: 'halfway' }, { at: -5, clip: 'five-left' }] : [],
  });

/** A rest. Before reps that start by lowering, the circle fills during the rest so the first rep can shrink it. */
const restStep = (seconds: number, next: GuidedClip | null = null, motion: BreathMotion = 'contract'): GuidedStep[] =>
  next
    ? [step('Rest', seconds, 'rest', motion, { timer: true, cues: [{ at: -2.5, clip: next }] })]
    : [step('Rest', seconds, 'rest', motion, { timer: true })];

/** Hold one side, switch, hold the other side. */
const sides = (seconds: number, first: GuidedClip = 'right-side', second: GuidedClip = 'left-side'): GuidedStep[] => [
  hold(GUIDED_CLIP_TEXT[first].replace('.', ''), seconds, first),
  // Time to change stance (a half kneel, the other heel) before the next hold.
  step('Switch sides', 5, 'switch-sides', 'still', { fixed: true, timer: true }),
  hold(GUIDED_CLIP_TEXT[second].replace('.', ''), seconds, second),
];

const prompt = (label: string, seconds: number, clip: GuidedClip): GuidedStep =>
  step(label, seconds, clip, 'still', { timer: true });

export const GUIDED_ROUTINES: readonly GuidedRoutine[] = [
  // Calisthenics
  {
    id: 'squats',
    name: 'Bodyweight squats',
    intro: 'squats-intro',
    introSeconds: 12,
    outro: 'great-work',
    steps: [...reps(12, 3), ...restStep(30, 'last-set', 'expand'), ...reps(12, 3)],
    paceHint: 'Seconds per squat and rest length',
    paceKind: 'tempo',
  },
  {
    id: 'pushups',
    name: 'Push-ups',
    intro: 'pushups-intro',
    introSeconds: 12,
    outro: 'great-work',
    steps: [...reps(10, 3), ...restStep(30, 'last-set', 'expand'), ...reps(10, 3)],
    paceHint: 'Seconds per push-up and rest length',
    paceKind: 'tempo',
    setupSeconds: 6,
  },
  {
    id: 'situps',
    name: 'Sit-ups',
    intro: 'situps-intro',
    introSeconds: 12,
    outro: 'great-work',
    steps: [...reps(12, 3, 'expand'), ...restStep(30, 'last-set'), ...reps(12, 3, 'expand')],
    paceHint: 'Seconds per sit-up and rest length',
    paceKind: 'tempo',
    setupSeconds: 6,
  },
  {
    id: 'plank',
    name: 'Forearm plank',
    intro: 'plank-intro',
    introSeconds: 12,
    outro: 'great-work',
    steps: [hold('Hold', 30, 'go', true), ...restStep(20, 'last-set'), hold('Hold', 30, 'go', true)],
    paceHint: 'Length of the rest (the holds stay 30 seconds)',
    paceKind: 'length',
    setupSeconds: 6,
  },
  {
    id: 'lunges',
    name: 'Reverse lunges',
    intro: 'lunges-intro',
    introSeconds: 12,
    outro: 'great-work',
    steps: [
      step('Right leg', 2, 'right-side', 'expand', { fixed: true }),
      ...reps(8, 3.5),
      step('Switch sides', 4, 'switch-sides', 'expand', { fixed: true, timer: true }),
      ...reps(8, 3.5),
    ],
    paceHint: 'Seconds per lunge',
    paceKind: 'tempo',
  },
  {
    id: 'glute-bridge',
    name: 'Glute bridges',
    intro: 'bridges-intro',
    introSeconds: 12,
    outro: 'great-work',
    steps: [...reps(15, 3, 'expand', 1), ...restStep(25, 'last-set'), ...reps(15, 3, 'expand', 1)],
    paceHint: 'Seconds per bridge and rest length',
    paceKind: 'tempo',
    setupSeconds: 6,
  },
  {
    id: 'calf-raises',
    name: 'Calf raises',
    intro: 'calves-intro',
    introSeconds: 10,
    outro: 'great-work',
    steps: [...reps(20, 2.5, 'expand', 0.5), ...restStep(20, 'last-set'), ...reps(20, 2.5, 'expand', 0.5)],
    paceHint: 'Seconds per raise and rest length',
    paceKind: 'tempo',
  },
  {
    id: 'wall-sit',
    name: 'Wall sit',
    intro: 'wallsit-intro',
    introSeconds: 12,
    outro: 'great-work',
    steps: [hold('Hold', 30, 'go', true), ...restStep(25, 'last-set'), hold('Hold', 30, 'go', true)],
    paceHint: 'Length of the rest (the holds stay 30 seconds)',
    paceKind: 'length',
    setupSeconds: 6,
  },
  {
    id: 'chair-dips',
    name: 'Chair dips',
    intro: 'dips-intro',
    introSeconds: 12,
    outro: 'great-work',
    steps: [...reps(10, 3), ...restStep(30, 'last-set', 'expand'), ...reps(10, 3)],
    paceHint: 'Seconds per dip and rest length',
    paceKind: 'tempo',
    setupSeconds: 6,
  },
  {
    id: 'jumping-jacks',
    name: 'Jumping jacks',
    intro: 'jacks-intro',
    introSeconds: 10,
    outro: 'great-work',
    steps: [
      hold('Jump', 30, 'go', true),
      ...restStep(15, 'next-set'),
      hold('Jump', 30, 'go', true),
      ...restStep(15, 'last-set'),
      hold('Jump', 30, 'go', true),
    ],
    paceHint: 'Length of the rests (the rounds stay 30 seconds)',
    paceKind: 'length',
  },
  {
    id: 'circuit',
    name: 'Mini circuit',
    intro: 'circuit-intro',
    introSeconds: 10,
    outro: 'great-work',
    steps: [1, 2, 3].flatMap((round) => [
      step('Squats', 2, 'cue-squats', 'expand', { fixed: true }),
      ...reps(10, 3),
      // Time to get down into push-up position.
      step('Push-ups', 4, 'cue-pushups', 'expand', { fixed: true, timer: true }),
      ...reps(8, 3),
      step('Plank', 3, 'cue-plank', 'still', { fixed: true, timer: true }),
      hold('Plank', 20, 'go', true),
      ...(round < 3 ? restStep(30, round === 2 ? 'last-set' : 'next-set') : []),
    ]),
    paceHint: 'Seconds per rep and rest length (the plank stays 20 seconds)',
    paceKind: 'tempo',
  },

  // Desk stretches
  {
    id: 'neck-release',
    name: 'Neck release',
    intro: 'neck-intro',
    introSeconds: 10,
    outro: 'stretch-finish',
    steps: sides(30),
    paceHint: 'Length of each hold',
    paceKind: 'length',
  },
  {
    id: 'chin-tucks',
    name: 'Chin tucks',
    intro: 'chin-intro',
    introSeconds: 10,
    outro: 'stretch-finish',
    steps: Array.from({ length: 10 }, (_, i) => [
      step(`Tuck ${i + 1} of 10`, 3, NUMBERS[i], 'contract', { timer: true }),
      step('Release', 2, null, 'expand'),
    ]).flat(),
    paceHint: 'Length of each tuck',
    paceKind: 'length',
  },
  {
    id: 'shoulder-rolls',
    name: 'Shoulder rolls and reach',
    intro: 'shoulders-intro',
    introSeconds: 5,
    outro: 'stretch-finish',
    steps: [
      step('Roll backward', 15, 'roll-back', 'still', { timer: true }),
      step('Roll forward', 15, 'roll-forward', 'still', { timer: true }),
      step('Reach up', 10, 'reach-up', 'expand', { timer: true }),
      step('Lean left', 8, 'lean-left', 'still', { timer: true }),
      step('Lean right', 8, 'lean-right', 'still', { timer: true }),
      step('Arms down', 6, 'arms-down', 'contract'),
    ],
    paceHint: 'Length of each part',
    paceKind: 'length',
  },
  {
    id: 'chest-opener',
    name: 'Doorway chest opener',
    intro: 'chest-intro',
    introSeconds: 12,
    outro: 'stretch-finish',
    steps: [hold('Hold', 30), step('Release', 10, 'release', 'contract', { timer: true }), hold('Hold', 30)],
    paceHint: 'Length of each hold',
    paceKind: 'length',
    setupSeconds: 6,
  },
  {
    id: 'seated-twist',
    name: 'Seated spinal twist',
    intro: 'twist-intro',
    introSeconds: 12,
    outro: 'stretch-finish',
    steps: sides(30),
    paceHint: 'Length of each hold',
    paceKind: 'length',
  },
  {
    id: 'hip-flexor',
    name: 'Hip flexor stretch',
    intro: 'hip-intro',
    introSeconds: 12,
    outro: 'stretch-finish',
    steps: sides(45),
    paceHint: 'Length of each hold',
    paceKind: 'length',
    setupSeconds: 6,
  },
  {
    id: 'wrist-care',
    name: 'Wrist and forearm stretch',
    intro: 'wrist-intro',
    introSeconds: 5,
    outro: 'stretch-finish',
    steps: [
      step('Palm up', 15, 'palm-up', 'still', { timer: true }),
      step('Palm down', 15, 'palm-down', 'still', { timer: true }),
      step('Switch sides', 3, 'switch-sides', 'still', { fixed: true }),
      step('Palm up', 15, 'palm-up', 'still', { timer: true }),
      step('Palm down', 15, 'palm-down', 'still', { timer: true }),
      step('Wrist circles', 12, 'wrist-circles', 'still', { timer: true, cues: [{ at: 0.5, clip: 'other-way' }] }),
    ],
    paceHint: 'Length of each stretch',
    paceKind: 'length',
  },
  {
    id: 'hamstring',
    name: 'Standing hamstring stretch',
    intro: 'hamstring-intro',
    introSeconds: 12,
    outro: 'stretch-finish',
    steps: sides(30),
    paceHint: 'Length of each hold',
    paceKind: 'length',
    setupSeconds: 6,
  },
  {
    id: 'cat-cow',
    name: 'Cat-cow',
    intro: 'catcow-intro',
    introSeconds: 8,
    outro: 'stretch-finish',
    steps: Array.from({ length: 10 }, (_, i) =>
      i < 2
        ? [step('Cow', 5, 'cow', 'expand'), step('Cat', 5, 'cat', 'contract')]
        : [step('Cow', 5, NUMBERS[i], 'expand'), step('Cat', 5, null, 'contract')]
    ).flat(),
    paceHint: 'Length of each breath',
    paceKind: 'tempo',
    setupSeconds: 6,
  },

  // Eye care
  {
    id: 'eyes-20-20-20',
    name: 'Rest your eyes (20-20-20)',
    intro: '202020-intro',
    introSeconds: 10,
    outro: 'eyes-finish',
    steps: [step('Look far away', 20, 'go', 'still', { timer: true, fixed: true, cues: [{ at: -5, clip: 'five-left' }] })],
    paceHint: 'Twenty seconds, as the rule says',
    paceKind: 'none',
  },
  {
    id: 'palming',
    name: 'Palming',
    intro: 'palming-intro',
    introSeconds: 10,
    outro: 'open-eyes',
    steps: [step('Rest in the dark', 60, 'close-eyes', 'still', { timer: true, cues: [{ at: 0.5, clip: 'halfway' }] })],
    paceHint: 'How long you rest',
    paceKind: 'length',
  },
  {
    id: 'blink-reset',
    name: 'Blink reset',
    intro: 'blink-intro',
    introSeconds: 7,
    outro: 'eyes-finish',
    steps: [
      ...Array.from({ length: 10 }, (_, i) => step(`Blink ${i + 1} of 10`, 2, 'blink', i % 2 ? 'expand' : 'contract')),
      step('Eyes closed', 20, 'close-eyes', 'still', { timer: true }),
      step('Open', 3, 'open-eyes', 'expand', { fixed: true }),
    ],
    paceHint: 'Seconds per blink and rest length',
    paceKind: 'tempo',
  },
  {
    id: 'focus-shift',
    name: 'Near-far focus',
    intro: 'focus-intro',
    introSeconds: 10,
    outro: 'eyes-finish',
    steps: Array.from({ length: 10 }, () => [step('Near', 4, 'near', 'contract'), step('Far', 4, 'far', 'expand')]).flat(),
    paceHint: 'How long you hold each focus',
    paceKind: 'tempo',
  },
  {
    id: 'eye-circles',
    name: 'Eye circles',
    intro: 'circles-intro',
    introSeconds: 7,
    outro: 'eyes-finish',
    steps: [
      ...Array.from({ length: 5 }, (_, round) => [
        // The first circle is spoken, so it goes a little slower at every pace.
        step('Up', round === 0 ? 2 : 1.5, round === 0 ? 'up' : null, 'expand', { fixed: round === 0 }),
        step('Right', round === 0 ? 2 : 1.5, round === 0 ? 'right' : null, 'still', { fixed: round === 0 }),
        step('Down', round === 0 ? 2 : 1.5, round === 0 ? 'down' : null, 'contract', { fixed: round === 0 }),
        step('Left', round === 0 ? 2 : 1.5, round === 0 ? 'left' : null, 'still', { fixed: round === 0 }),
      ]).flat(),
      step('Other way', 2.5, 'other-way', 'still', { fixed: true }),
      ...Array.from({ length: 5 }, () => [
        step('Up', 1.5, null, 'expand'),
        step('Left', 1.5, null, 'still'),
        step('Down', 1.5, null, 'contract'),
        step('Right', 1.5, null, 'still'),
      ]).flat(),
    ],
    paceHint: 'Speed of each circle',
    paceKind: 'tempo',
  },

  // Mindfulness
  {
    id: 'grounding-54321',
    name: '5-4-3-2-1 grounding',
    intro: 'ground-intro',
    introSeconds: 8,
    outro: 'mind-finish',
    steps: [
      prompt('5 things you can see', 25, 'see-5'),
      prompt('4 things you can feel', 22, 'feel-4'),
      prompt('3 things you can hear', 20, 'hear-3'),
      prompt('2 things you can smell', 15, 'smell-2'),
      prompt('1 thing you can taste', 12, 'taste-1'),
    ],
    paceHint: 'Time for each sense',
    paceKind: 'length',
  },
  {
    id: 'body-scan',
    name: 'Quick body scan',
    intro: 'scan-intro',
    introSeconds: 12,
    outro: 'mind-finish',
    steps: [
      prompt('Head', 20, 'scan-head'),
      prompt('Face and jaw', 25, 'scan-face'),
      prompt('Neck and shoulders', 25, 'scan-shoulders'),
      prompt('Arms and hands', 25, 'scan-arms'),
      prompt('Chest and belly', 25, 'scan-chest'),
      prompt('Hips, legs and feet', 25, 'scan-legs'),
    ],
    paceHint: 'Time for each part of the body',
    paceKind: 'length',
  },
  {
    id: 'mindful-minute',
    name: 'One mindful minute',
    intro: 'minute-intro',
    introSeconds: 10,
    outro: 'mind-finish',
    steps: [
      step('Count your breaths', 60, null, 'still', { timer: true, fixed: true, cues: [{ at: 0.5, clip: 'minute-mid' }] }),
    ],
    paceHint: 'Exactly one minute',
    paceKind: 'none',
  },
  {
    id: 'loving-kindness',
    name: 'Kind wishes',
    intro: 'kind-intro',
    introSeconds: 9,
    outro: 'mind-finish',
    steps: [
      prompt('Yourself', 40, 'kind-self'),
      prompt('Someone you love', 40, 'kind-loved'),
      prompt('Someone difficult', 40, 'kind-difficult'),
      prompt('Everyone', 30, 'kind-all'),
    ],
    paceHint: 'Time for each wish',
    paceKind: 'length',
  },
  {
    id: 'mindful-sip',
    name: 'Mindful tea or coffee',
    intro: 'tea-intro',
    introSeconds: 7,
    outro: 'mind-finish',
    steps: [
      prompt('Warmth', 20, 'tea-warmth'),
      prompt('Smell', 20, 'tea-smell'),
      prompt('First sip', 30, 'tea-sip'),
      prompt('Keep sipping', 60, 'tea-again'),
    ],
    paceHint: 'Time for each step',
    paceKind: 'length',
  },
  {
    id: 'gratitude',
    name: 'Three good things',
    intro: 'good-intro',
    introSeconds: 7,
    outro: 'mind-finish',
    steps: [prompt('First good thing', 35, 'good-1'), prompt('Second', 30, 'good-2'), prompt('Third', 30, 'good-3')],
    paceHint: 'Time for each good thing',
    paceKind: 'length',
  },
];

export const GUIDED_ROUTINE_IDS = GUIDED_ROUTINES.map((r) => r.id);

export const getGuidedRoutine = (id: string): GuidedRoutine | undefined => GUIDED_ROUTINES.find((r) => r.id === id);

/** Clips a routine needs: intro, every step and cue, and the outro. */
export const clipsForRoutine = (routine: GuidedRoutine): GuidedClip[] => [
  ...new Set<GuidedClip>([
    routine.intro,
    ...routine.steps.flatMap((s) => [...(s.clip ? [s.clip] : []), ...(s.cues ?? []).map((c) => c.clip)]),
    routine.outro,
  ]),
];
