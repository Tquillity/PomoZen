/** Gentle prompts shown when a break starts. */
export const BREAK_PROMPTS: readonly { title: string; body: string }[] = [
  { title: 'Stretch', body: 'Roll your shoulders, reach up high, and let your arms drop slowly.' },
  { title: 'Drink some water', body: 'A few sips now keeps your focus fresh for the next session.' },
  { title: 'Rest your eyes (20-20-20)', body: 'Look at something about 20 feet (6 m) away for 20 seconds.' },
  { title: 'Breathe', body: 'Take three slow breaths, longer on the way out than on the way in.' },
  { title: 'Move a little', body: 'Stand up, walk a few steps, or shake out your hands.' },
];

/** Deterministic prompt for a break, so it stays the same across re-renders. */
export const getBreakPrompt = (pomodorosCompleted: number) =>
  BREAK_PROMPTS[Math.abs(pomodorosCompleted) % BREAK_PROMPTS.length];

export const BOX_BREATHING_STEPS: readonly string[] = [
  'Breathe in',
  'Hold',
  'Breathe out',
  'Hold',
];
