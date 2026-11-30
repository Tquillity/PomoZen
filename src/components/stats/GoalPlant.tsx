import { cn } from '../../utils/cn';
import { describePlant, getPlantStage } from '../../utils/plantGrowth';

interface GoalPlantProps {
  completed: number;
  goal: number;
}

/**
 * A plant that grows with progress toward the daily goal. Purely decorative
 * motion (gentle fades, none under reduced motion) with a text alternative.
 */
export const GoalPlant = ({ completed, goal }: GoalPlantProps) => {
  const stage = getPlantStage(completed, goal);
  const show = (minStage: number) => (stage >= minStage ? 'opacity-100 scale-100' : 'opacity-0 scale-50');
  // Stem grows from a nub (stage 0) to full height (stage 3+).
  const stemScale = [0.12, 0.4, 0.65, 1, 1][stage];

  return (
    <svg
      viewBox="0 0 64 80"
      className="h-20 w-16 shrink-0"
      role="img"
      aria-label={describePlant(completed, goal)}
    >
      {/* Stem */}
      <g className="plant-part" style={{ transform: `scaleY(${stemScale})` }}>
        <path d="M32 62 C32 50 31 38 32 22" strokeWidth="3" strokeLinecap="round" fill="none" className="stroke-(--plant-stem)" />
      </g>
      {/* Seed / first sprout leaves */}
      <path d="M32 56 C26 54 24 50 25 47 C29 47 32 50 32 56Z" className={cn('plant-part fill-(--plant-leaf-soft)', show(1))} />
      <path d="M32 56 C38 54 40 50 39 47 C35 47 32 50 32 56Z" className={cn('plant-part fill-(--plant-leaf-soft)', show(1))} />
      {/* Middle leaves */}
      <path d="M32 46 C22 46 17 40 17 34 C25 33 31 38 32 46Z" className={cn('plant-part fill-(--plant-leaf)', show(2))} />
      <path d="M32 42 C42 42 47 36 47 30 C39 29 33 34 32 42Z" className={cn('plant-part fill-(--plant-leaf)', show(2))} />
      {/* Upper leaves */}
      <path d="M32 33 C24 32 21 27 22 22 C28 22 32 27 32 33Z" className={cn('plant-part fill-(--plant-leaf)', show(3))} />
      <path d="M32 30 C40 29 43 24 42 19 C36 19 32 24 32 30Z" className={cn('plant-part fill-(--plant-leaf)', show(3))} />
      {/* Bloom */}
      <g className={cn('plant-part', show(4))}>
        <circle cx="32" cy="14" r="4.5" className="fill-(--plant-bloom)" />
        <circle cx="26.5" cy="17" r="4" className="fill-(--plant-bloom)" />
        <circle cx="37.5" cy="17" r="4" className="fill-(--plant-bloom)" />
        <circle cx="28.5" cy="22" r="3.5" className="fill-(--plant-bloom)" />
        <circle cx="35.5" cy="22" r="3.5" className="fill-(--plant-bloom)" />
        <circle cx="32" cy="18.5" r="3" className="fill-(--plant-bloom-center)" />
      </g>
      {/* Soil and pot */}
      <ellipse cx="32" cy="62" rx="16" ry="3" className="fill-(--plant-soil)" />
      <path d="M17 62 H47 L43 78 H21 Z" className="fill-(--plant-pot)" />
    </svg>
  );
};
