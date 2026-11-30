import type { BreathPatternId } from './breathPatterns';

/**
 * Break idea library: short, practical things to do during a Pomodoro break.
 *
 * Every idea fits a 5-minute short break unless it is marked `longOnly`,
 * in which case it is only offered during a long break. Doses are written for
 * an ordinary desk worker without equipment; cues focus on safe form.
 */

/** Keep in sync with `BreakCategorySchema` in persistSchemas. */
export type BreakCategory =
  | 'random'
  | 'calisthenics'
  | 'mobility'
  | 'breathwork'
  | 'mindfulness'
  | 'eyes'
  | 'walk'
  | 'refresh'
  | 'chores';

export type BreakIdeaCategory = Exclude<BreakCategory, 'random'>;

export interface BreakIdea {
  id: string;
  category: BreakIdeaCategory;
  title: string;
  /** How much to do, e.g. "2 × 10 reps" or "60 seconds". */
  dose: string;
  body: string;
  /** Form or technique cues, shown as a short list. */
  cues: readonly string[];
  /** Only offered during a long break. */
  longOnly?: boolean;
  /** Offers this guided breathing technique (with voice). */
  guided?: BreathPatternId;
}

export interface BreakCategoryInfo {
  id: BreakCategory;
  label: string;
  description: string;
}

export const DEFAULT_BREAK_CATEGORY: BreakCategory = 'random';

export const BREAK_CATEGORIES: readonly BreakCategoryInfo[] = [
  { id: 'random', label: 'Mix it up', description: 'A random idea from every category' },
  { id: 'calisthenics', label: 'Calisthenics', description: 'Bodyweight moves, no equipment' },
  { id: 'mobility', label: 'Desk stretches', description: 'Undo the sitting posture' },
  { id: 'breathwork', label: 'Breathwork', description: 'Guided breathing to reset' },
  { id: 'mindfulness', label: 'Mindfulness', description: 'Quiet the mind for a moment' },
  { id: 'eyes', label: 'Eye care', description: 'Rest eyes that stare at a screen' },
  { id: 'walk', label: 'Walk & fresh air', description: 'Get up and get some daylight' },
  { id: 'refresh', label: 'Water & posture', description: 'Hydrate, snack and reset your desk' },
  { id: 'chores', label: 'Home chores', description: 'Small tasks that clear your space' },
];

export const BREAK_CATEGORY_IDS: readonly BreakCategory[] = BREAK_CATEGORIES.map((c) => c.id);

export const isBreakCategory = (value: unknown): value is BreakCategory =>
  typeof value === 'string' && (BREAK_CATEGORY_IDS as readonly string[]).includes(value);

export const getBreakCategoryInfo = (id: BreakCategory): BreakCategoryInfo =>
  BREAK_CATEGORIES.find((c) => c.id === id) ?? BREAK_CATEGORIES[0];

export const BREAK_IDEAS: readonly BreakIdea[] = [
  // Calisthenics
  {
    id: 'squats',
    category: 'calisthenics',
    title: 'Bodyweight squats',
    dose: '2 × 12 reps',
    body: 'Wakes up the biggest muscles in your body and gets blood moving after sitting.',
    cues: [
      'Feet shoulder-width apart, toes turned out slightly.',
      'Sit back and down as if onto a chair, chest up.',
      'Knees track over your toes; heels stay on the floor.',
      'Stand tall and squeeze your glutes at the top.',
    ],
  },
  {
    id: 'pushups',
    category: 'calisthenics',
    title: 'Push-ups',
    dose: '2 × 8–12 reps',
    body: 'Strengthens chest, shoulders and arms. Use a desk or wall to make it easier.',
    cues: [
      'Hands just wider than shoulders, body in one straight line.',
      'Brace your stomach so your hips do not sag.',
      'Lower until your chest is a fist above the floor, elbows at about 45°.',
      'Too hard? Hands on the desk edge or knees on the floor.',
    ],
  },
  {
    id: 'situps',
    category: 'calisthenics',
    title: 'Sit-ups',
    dose: '2 × 12 reps',
    body: 'Works the abdominals. Slow and controlled beats fast and many.',
    cues: [
      'Lie on your back, knees bent, feet flat on the floor.',
      'Cross your arms over your chest, or fingertips lightly at your temples.',
      'Curl up one vertebra at a time; do not pull on your neck.',
      'Lower slowly on the way down and breathe out on the way up.',
    ],
  },
  {
    id: 'plank',
    category: 'calisthenics',
    title: 'Forearm plank',
    dose: '2 × 30 seconds',
    body: 'Builds core strength that supports your back while you sit.',
    cues: [
      'Elbows under shoulders, forearms flat.',
      'Body straight from head to heels; squeeze glutes and thighs.',
      'Keep breathing; do not hold your breath.',
      'Too hard? Drop to your knees and keep the line from knees to head.',
    ],
  },
  {
    id: 'lunges',
    category: 'calisthenics',
    title: 'Reverse lunges',
    dose: '2 × 8 per leg',
    body: 'Trains legs and balance, and is kinder to the knees than forward lunges.',
    cues: [
      'Step one foot back and lower until both knees are near 90°.',
      'Front knee stays above the ankle, torso upright.',
      'Push through the front heel to return.',
      'Hold the desk lightly if you need balance.',
    ],
  },
  {
    id: 'glute-bridge',
    category: 'calisthenics',
    title: 'Glute bridges',
    dose: '2 × 15 reps',
    body: 'Switches on the glutes that go to sleep when you sit all day.',
    cues: [
      'Lie on your back, knees bent, feet hip-width apart.',
      'Press through your heels and lift your hips until body and thighs line up.',
      'Squeeze at the top for a second without arching your lower back.',
      'Lower slowly.',
    ],
  },
  {
    id: 'calf-raises',
    category: 'calisthenics',
    title: 'Calf raises',
    dose: '2 × 20 reps',
    body: 'Pumps blood back up from your legs. Easy to do right next to your desk.',
    cues: [
      'Stand tall, feet hip-width, hands on the desk for balance.',
      'Rise onto the balls of your feet as high as you can.',
      'Pause for a second at the top, then lower slowly.',
    ],
  },
  {
    id: 'wall-sit',
    category: 'calisthenics',
    title: 'Wall sit',
    dose: '2 × 30–45 seconds',
    body: 'A quiet, no-jump leg burner that builds endurance.',
    cues: [
      'Back flat against a wall, slide down until thighs are near parallel.',
      'Knees above ankles, not past your toes.',
      'Arms relaxed; breathe steadily.',
    ],
  },
  {
    id: 'chair-dips',
    category: 'calisthenics',
    title: 'Chair dips',
    dose: '2 × 10 reps',
    body: 'Works the back of the arms. Use a sturdy chair without wheels.',
    cues: [
      'Hands on the seat edge beside your hips, fingers forward.',
      'Slide off and lower until elbows are near 90°, shoulders down.',
      'Keep your back close to the chair; press up through your palms.',
      'Bend your knees more to make it easier.',
    ],
  },
  {
    id: 'jumping-jacks',
    category: 'calisthenics',
    title: 'Jumping jacks',
    dose: '3 × 30 seconds',
    body: 'Quick cardio that raises your heart rate and your alertness.',
    cues: [
      'Land softly on the balls of your feet.',
      'Quiet option: step one foot out at a time instead of jumping.',
      'Rest 15 seconds between rounds.',
    ],
  },
  {
    id: 'circuit',
    category: 'calisthenics',
    title: 'Mini circuit',
    dose: '3 rounds',
    body: '10 squats, 8 push-ups, 20-second plank, then rest 30 seconds. Repeat.',
    cues: [
      'Move with control; form before speed.',
      'Use the easier push-up and plank versions if needed.',
      'Finish with a few slow breaths.',
    ],
    longOnly: true,
  },

  // Desk stretches & mobility
  {
    id: 'neck-release',
    category: 'mobility',
    title: 'Neck release',
    dose: '30 seconds per side',
    body: 'Eases the tension that builds when your head drifts toward the screen.',
    cues: [
      'Sit tall and drop your right ear toward your right shoulder.',
      'Rest your right hand lightly on your head; do not pull.',
      'Reach your left fingertips toward the floor to deepen it.',
      'Switch sides.',
    ],
  },
  {
    id: 'chin-tucks',
    category: 'mobility',
    title: 'Chin tucks',
    dose: '10 slow reps',
    body: 'Counters "tech neck" by strengthening the muscles that hold your head up.',
    cues: [
      'Look straight ahead, shoulders relaxed.',
      'Glide your chin straight back to make a double chin.',
      'Hold 3 seconds and release. Do not tilt your head down.',
    ],
  },
  {
    id: 'shoulder-rolls',
    category: 'mobility',
    title: 'Shoulder rolls and reach',
    dose: '60 seconds',
    body: 'Roll your shoulders, reach up high, and let your arms drop slowly.',
    cues: [
      '10 big shoulder rolls backward, then 10 forward.',
      'Interlace your fingers and reach up, palms to the ceiling.',
      'Lean gently left and right, then let your arms float down.',
    ],
  },
  {
    id: 'chest-opener',
    category: 'mobility',
    title: 'Doorway chest opener',
    dose: '2 × 30 seconds',
    body: 'Opens a chest that has been rounded over a keyboard.',
    cues: [
      'Forearms on the door frame, elbows at shoulder height.',
      'Step one foot through until you feel a stretch across your chest.',
      'Keep your ribs down and your neck long.',
    ],
  },
  {
    id: 'seated-twist',
    category: 'mobility',
    title: 'Seated spinal twist',
    dose: '30 seconds per side',
    body: 'Mobilises the spine and gently stretches the back.',
    cues: [
      'Sit tall, feet flat.',
      'Breathe in to lengthen, then breathe out and turn to the right.',
      'Hold the backrest lightly; turn from your middle, not your neck.',
      'Switch sides.',
    ],
  },
  {
    id: 'hip-flexor',
    category: 'mobility',
    title: 'Hip flexor stretch',
    dose: '45 seconds per side',
    body: 'Sitting shortens the front of the hips. This lengthens them again.',
    cues: [
      'Half-kneel with your right knee down (use a cushion).',
      'Tuck your pelvis under and squeeze your right glute.',
      'Shift forward slightly until you feel the front of the right hip.',
      'Switch sides.',
    ],
  },
  {
    id: 'wrist-care',
    category: 'mobility',
    title: 'Wrist and forearm stretch',
    dose: '30 seconds each way',
    body: 'Relieves forearms that type and click all day.',
    cues: [
      'Arm straight in front, palm up; gently pull the fingers down.',
      'Then palm down; gently pull the back of the hand toward you.',
      'Finish with 10 slow wrist circles each way.',
    ],
  },
  {
    id: 'hamstring',
    category: 'mobility',
    title: 'Standing hamstring stretch',
    dose: '30 seconds per leg',
    body: 'Loosens the back of the legs, which helps the lower back too.',
    cues: [
      'Heel on a low step or chair rung, leg straight.',
      'Hinge forward from the hips with a flat back.',
      'Stop at a gentle pull; never bounce.',
    ],
  },
  {
    id: 'cat-cow',
    category: 'mobility',
    title: 'Cat-cow',
    dose: '10 slow rounds',
    body: 'Moves every part of the spine in time with your breath.',
    cues: [
      'Hands under shoulders, knees under hips.',
      'Breathe in: drop the belly, lift the chest and gaze.',
      'Breathe out: round the back and tuck the chin.',
    ],
  },

  // Breathwork
  {
    id: 'box-breathing',
    category: 'breathwork',
    title: 'Box breathing',
    dose: '1–5 minutes',
    body: 'Breathe in, hold, breathe out and hold, 4 seconds each. A guided voice keeps time.',
    cues: [
      'Sit tall with your feet flat, shoulders soft.',
      'Breathe in through your nose, low into your belly.',
      'Keep the holds relaxed, not strained.',
    ],
    guided: 'box',
  },
  {
    id: 'physiological-sigh',
    category: 'breathwork',
    title: 'Physiological sigh',
    dose: '5 rounds',
    body: 'The fastest way to calm down: a double inhale followed by a long exhale.',
    cues: [
      'Breathe in through the nose until full.',
      'Take a second, short sip of air on top.',
      'Let it all out slowly through the mouth.',
    ],
    guided: 'sigh',
  },
  {
    id: 'four-seven-eight',
    category: 'breathwork',
    title: '4-7-8 breathing',
    dose: '4 rounds',
    body: 'A long hold and longer exhale switch your body into rest mode.',
    cues: [
      'Breathe in quietly through your nose for 4.',
      'Hold for 7.',
      'Breathe out through your mouth with a soft whoosh for 8.',
      'Feeling light-headed? Return to normal breathing.',
    ],
    guided: '478',
  },
  {
    id: 'coherent-breathing',
    category: 'breathwork',
    title: 'Coherent breathing',
    dose: '2 minutes',
    body: 'About six breaths a minute: 5 seconds in, 5 seconds out, no holds.',
    cues: [
      'Breathe through your nose.',
      'Let the belly rise on the way in and fall on the way out.',
      'Keep it smooth, like a slow wave.',
    ],
    guided: 'coherent',
  },
  {
    id: 'extended-exhale',
    category: 'breathwork',
    title: 'Longer exhale',
    dose: '10 breaths',
    body: 'Take slow breaths that are longer on the way out than on the way in.',
    cues: ['Breathe in for 4.', 'Breathe out for 8.', 'Relax your jaw and shoulders on each exhale.'],
    guided: 'exhale',
  },
  {
    id: 'energizing-breath',
    category: 'breathwork',
    title: 'Energizing breath',
    dose: '1–2 minutes',
    body: 'Ten quick, strong nose breaths, then a calm rest. A natural pick-me-up after a slump.',
    cues: [
      'Sit upright; keep the breaths through the nose.',
      'Let the belly pump; keep shoulders still.',
      'Stop and breathe normally if you feel dizzy. Skip it if you are pregnant or have high blood pressure.',
    ],
    guided: 'energize',
  },
  {
    id: 'alternate-nostril',
    category: 'breathwork',
    title: 'Alternate nostril breathing',
    dose: '2–3 minutes',
    body: 'Breathing through one nostril at a time is calming and balancing.',
    cues: [
      'Right thumb closes the right nostril; ring finger closes the left.',
      'In through the left, switch, out through the right.',
      'In through the right, switch, out through the left.',
    ],
    guided: 'nostril',
  },
  {
    id: 'triangle-breathing',
    category: 'breathwork',
    title: 'Triangle breathing',
    dose: '1–3 minutes',
    body: 'Breathe in, hold and breathe out for 4 counts each. A gentle version of box breathing.',
    cues: ['Breathe through the nose.', 'Keep the hold soft, with an open throat.'],
    guided: 'triangle',
  },
  {
    id: 'humming-bee',
    category: 'breathwork',
    title: 'Humming bee breath',
    dose: '1–3 minutes',
    body: 'A soft hum on every exhale quiets a busy mind and relaxes the face.',
    cues: [
      'Close your eyes; lips together, teeth slightly apart.',
      'Breathe in through the nose.',
      'Hum gently like a bee as you breathe out. Feel the buzz in your face.',
    ],
    guided: 'bee',
  },

  // Mindfulness
  {
    id: 'grounding-54321',
    category: 'mindfulness',
    title: '5-4-3-2-1 grounding',
    dose: '2 minutes',
    body: 'Pulls your attention out of your head and into the room around you.',
    cues: [
      'Name 5 things you can see.',
      '4 things you can feel, 3 you can hear.',
      '2 you can smell and 1 you can taste.',
    ],
  },
  {
    id: 'body-scan',
    category: 'mindfulness',
    title: 'Quick body scan',
    dose: '3 minutes',
    body: 'Notice tension you have been carrying and let it go.',
    cues: [
      'Close your eyes and start at the top of your head.',
      'Move your attention slowly down: face, jaw, shoulders, hands, belly, legs.',
      'Wherever you find tension, breathe out and soften it.',
    ],
  },
  {
    id: 'mindful-minute',
    category: 'mindfulness',
    title: 'One mindful minute',
    dose: '60 seconds',
    body: 'Simply count your breaths. That is the whole exercise.',
    cues: [
      'Count each exhale from 1 to 10, then start over.',
      'Lost count? Smile and start again at 1.',
      'No need to change how you breathe.',
    ],
  },
  {
    id: 'gratitude',
    category: 'mindfulness',
    title: 'Three good things',
    dose: '2 minutes',
    body: 'Write down three things that went well today, however small.',
    cues: ['Be specific: "the coffee was perfect" counts.', 'Notice why each one happened.'],
  },
  {
    id: 'mindful-sip',
    category: 'mindfulness',
    title: 'Mindful tea or coffee',
    dose: '3 minutes',
    body: 'Drink something warm with your full attention and no screen.',
    cues: ['Notice the warmth of the cup in your hands.', 'Smell it before you sip.', 'Taste each sip slowly.'],
  },
  {
    id: 'brain-dump',
    category: 'mindfulness',
    title: 'Brain dump',
    dose: '2 minutes',
    body: 'Write every loose thought on paper so it stops tugging at your focus.',
    cues: ['No sorting, no judging, just write.', 'Circle anything that needs action later.'],
  },
  {
    id: 'loving-kindness',
    category: 'mindfulness',
    title: 'Kind wishes',
    dose: '3 minutes',
    body: 'A short loving-kindness practice that lifts mood and lowers stress.',
    cues: [
      'Silently repeat: "May I be well. May I be at ease."',
      'Then wish the same for someone you love.',
      'Then for someone you find difficult.',
    ],
    longOnly: true,
  },

  // Eye care
  {
    id: 'eyes-20-20-20',
    category: 'eyes',
    title: 'Rest your eyes (20-20-20)',
    dose: '20 seconds',
    body: 'Look at something about 20 feet (6 m) away for 20 seconds.',
    cues: ['A window view is ideal.', 'Let your focus soften; blink normally.'],
  },
  {
    id: 'palming',
    category: 'eyes',
    title: 'Palming',
    dose: '60 seconds',
    body: 'Warm darkness relaxes eye muscles that focus up close all day.',
    cues: [
      'Rub your palms together until warm.',
      'Cup them over closed eyes without pressing.',
      'Breathe slowly and enjoy the dark.',
    ],
  },
  {
    id: 'blink-reset',
    category: 'eyes',
    title: 'Blink reset',
    dose: '30 seconds',
    body: 'We blink far less at a screen. Re-wet dry eyes on purpose.',
    cues: ['Blink fully and slowly 10 times.', 'Then close your eyes gently for 20 seconds.'],
  },
  {
    id: 'focus-shift',
    category: 'eyes',
    title: 'Near-far focus',
    dose: '10 rounds',
    body: 'Exercises the focusing muscles of your eyes.',
    cues: [
      'Hold a thumb 25 cm from your face and focus on it.',
      'Shift focus to something across the room.',
      'Hold each for a slow breath.',
    ],
  },
  {
    id: 'eye-circles',
    category: 'eyes',
    title: 'Eye circles',
    dose: '5 each way',
    body: 'Gently moves the eyes through their full range.',
    cues: ['Keep your head still.', 'Trace a slow, large circle with your eyes.', 'Reverse direction.'],
  },

  // Walk & fresh air
  {
    id: 'walk-lap',
    category: 'walk',
    title: 'Walk a lap',
    dose: '3–5 minutes',
    body: 'Walk around your home, office or block at an easy pace.',
    cues: ['Leave your phone behind.', 'Swing your arms and look up and around.'],
  },
  {
    id: 'daylight',
    category: 'walk',
    title: 'Get some daylight',
    dose: '5 minutes',
    body: 'Daylight boosts alertness and helps you sleep better tonight.',
    cues: ['Step outside or stand at an open window.', 'Look toward the sky, not directly at the sun.'],
  },
  {
    id: 'stairs',
    category: 'walk',
    title: 'Take the stairs',
    dose: '2–3 flights',
    body: 'A short climb raises your heart rate more than you expect.',
    cues: ['Use the handrail.', 'Walk down slowly to give your knees a rest.'],
  },
  {
    id: 'march',
    category: 'walk',
    title: 'March in place',
    dose: '2 minutes',
    body: 'No space to walk? March on the spot with high knees.',
    cues: ['Stand tall; lift knees toward hip height.', 'Swing opposite arm to opposite knee.'],
  },
  {
    id: 'water-walk',
    category: 'walk',
    title: 'The long way to the water',
    dose: '3 minutes',
    body: 'Refill your glass at the furthest tap, or walk a loop before you come back.',
    cues: ['Walk tall with relaxed shoulders.', 'Take the stairs if there are any on the way.'],
  },
  {
    id: 'outdoor-walk',
    category: 'walk',
    title: 'Outdoor walk',
    dose: '10–15 minutes',
    body: 'A brisk walk outside is one of the best things you can do for focus and mood.',
    cues: ['Pick a route that loops back.', 'Notice five things you have never noticed before.'],
    longOnly: true,
  },

  // Water & posture
  {
    id: 'water',
    category: 'refresh',
    title: 'Drink some water',
    dose: '1 glass',
    body: 'Even mild dehydration dulls focus. A glass now keeps you sharp.',
    cues: ['Refill your bottle while you are up.', 'Add a slice of lemon if plain water is boring.'],
  },
  {
    id: 'posture-check',
    category: 'refresh',
    title: 'Posture check',
    dose: '60 seconds',
    body: 'Reset your setup so the next session is kinder to your body.',
    cues: [
      'Top of the screen at or slightly below eye level.',
      'Feet flat, knees about level with hips.',
      'Elbows close to your sides at about 90°.',
    ],
  },
  {
    id: 'healthy-snack',
    category: 'refresh',
    title: 'Healthy snack',
    dose: '5 minutes',
    body: 'Fuel up with something that will not cause a sugar crash.',
    cues: ['Try nuts, fruit, yoghurt or vegetables.', 'Eat away from the screen.'],
  },
  {
    id: 'face-splash',
    category: 'refresh',
    title: 'Cold water splash',
    dose: '30 seconds',
    body: 'Cool water on your face and wrists is an instant wake-up.',
    cues: ['Splash your face a few times.', 'Run cool water over your wrists.'],
  },
  {
    id: 'shake-out',
    category: 'refresh',
    title: 'Shake it out',
    dose: '30 seconds',
    body: 'Stand up, shake out your hands, arms and legs, and let your jaw go loose.',
    cues: ['Start with the hands, then arms, then each leg.', 'Finish with one big exhale.'],
  },

  // Home chores
  {
    id: 'clear-desk',
    category: 'chores',
    title: 'Clear your desk',
    dose: '3 minutes',
    body: 'A clear desk makes the next session feel lighter.',
    cues: ['Bring cups to the kitchen.', 'Bin scraps of paper and put pens away.'],
  },
  {
    id: 'dishes',
    category: 'chores',
    title: 'Empty or load the dishwasher',
    dose: '5 minutes',
    body: 'Small chores done in breaks free up your evening.',
    cues: ['Lift with your legs, not your back.', 'Stop when the timer ends; it can wait.'],
  },
  {
    id: 'plants',
    category: 'chores',
    title: 'Water the plants',
    dose: '3 minutes',
    body: 'Caring for something living is a calming change of pace.',
    cues: ['Check the soil first; not every plant needs water.', 'Wipe dust off a few leaves.'],
  },
  {
    id: 'tidy-room',
    category: 'chores',
    title: 'Five-minute tidy',
    dose: '5 minutes',
    body: 'Pick one surface or corner and make it neat.',
    cues: ['Put things where they live.', 'Done beats perfect.'],
  },
  {
    id: 'laundry',
    category: 'chores',
    title: 'Laundry step',
    dose: '5 minutes',
    body: 'Start a load, move it to the dryer, or fold one basket.',
    cues: ['Fold while standing to stretch your back.'],
  },
  {
    id: 'air-room',
    category: 'chores',
    title: 'Air out the room',
    dose: '5 minutes',
    body: 'Open a window wide. Fresh air lowers CO₂ and sharpens thinking.',
    cues: ['A short, wide-open airing beats a window left ajar.'],
  },
  {
    id: 'kitchen-wipe',
    category: 'chores',
    title: 'Wipe the kitchen counters',
    dose: '3 minutes',
    body: 'A quick reset that makes the kitchen feel calm again.',
    cues: ['Clear the counter first, then wipe in one direction.'],
  },
  {
    id: 'meal-prep',
    category: 'chores',
    title: 'Prep a meal ingredient',
    dose: '10–15 minutes',
    body: 'Chop vegetables, start rice or prepare tomorrow\'s lunch.',
    cues: ['Pick one task that saves time later.'],
    longOnly: true,
  },
];

/** Ideas that fit the given category and break length. */
export const getBreakIdeasFor = (category: BreakCategory, isLongBreak: boolean): BreakIdea[] =>
  BREAK_IDEAS.filter(
    (idea) => (category === 'random' || idea.category === category) && (isLongBreak || !idea.longOnly)
  );

/**
 * Spread consecutive seeds across the list (Knuth's multiplicative hash), so
 * "Mix it up" jumps between categories instead of walking through one.
 */
const spread = (seed: number, length: number) =>
  (Math.imul(Math.abs(Math.trunc(seed)) + 1, 2654435761) >>> 0) % length;

/** Deterministic idea for a break, so it stays the same across re-renders. */
export const getBreakIdea = (category: BreakCategory, seed: number, isLongBreak = false): BreakIdea => {
  const pool = getBreakIdeasFor(category, isLongBreak);
  const list = pool.length > 0 ? pool : getBreakIdeasFor('random', isLongBreak);
  const index = category === 'random' ? spread(seed, list.length) : Math.abs(Math.trunc(seed)) % list.length;
  return list[index];
};
