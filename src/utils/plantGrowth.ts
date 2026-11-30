/**
 * Calm growth stages for the daily goal plant. The plant only ever grows
 * through the day; there are no wilted or "failed" states.
 */
export type PlantStage = 0 | 1 | 2 | 3 | 4;

export const PLANT_STAGE_DESCRIPTIONS: Record<PlantStage, string> = {
  0: 'a seed resting in the soil',
  1: 'a small sprout',
  2: 'a young plant with its first leaves',
  3: 'a leafy plant',
  4: 'a plant in full bloom',
};

export const getPlantStage = (completed: number, goal: number): PlantStage => {
  if (completed <= 0) return 0;
  const ratio = completed / Math.max(1, goal);
  if (ratio >= 1) return 4;
  if (ratio >= 2 / 3) return 3;
  if (ratio >= 1 / 3) return 2;
  return 1;
};

export const describePlant = (completed: number, goal: number): string =>
  `Your plant is ${PLANT_STAGE_DESCRIPTIONS[getPlantStage(completed, goal)]}: ${completed} of ${goal} pomodoros today.`;
