import type { BreakCategory } from '../../utils/breakIdeas';

/** Stroke paths (24×24 viewBox) for each break category. */
const ICON_PATHS: Record<BreakCategory, string[]> = {
  // Shuffle arrows
  random: [
    'M16 3h5v5',
    'M4 20L21 3',
    'M21 16v5h-5',
    'M15 15l6 6',
    'M4 4l5 5',
  ],
  // Dumbbell
  calisthenics: [
    'M6.5 6.5v11',
    'M17.5 6.5v11',
    'M3.5 9v6',
    'M20.5 9v6',
    'M6.5 12h11',
  ],
  // Person stretching, arms up
  mobility: [
    'M12 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
    'M6 4l4 5h4l4-5',
    'M10 9l-1 6-2 6',
    'M14 9l1 6 2 6',
  ],
  // Wind
  breathwork: [
    'M3 8h10.5a2.5 2.5 0 1 0-2.5-2.5',
    'M3 12h15.5a2.5 2.5 0 1 1-2.5 2.5',
    'M3 16h7a2 2 0 1 1-2 2',
  ],
  // Lotus
  mindfulness: [
    'M12 20c-3-2-4.5-5-4.5-8.5C7.5 8 9.5 5 12 3.5c2.5 1.5 4.5 4.5 4.5 8 0 3.5-1.5 6.5-4.5 8.5z',
    'M12 20c-4 0-8-2.5-9-7 2.5-.5 4.5 0 6 1',
    'M12 20c4 0 8-2.5 9-7-2.5-.5-4.5 0-6 1',
  ],
  // Eye
  eyes: [
    'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z',
    'M12 14.75a2.75 2.75 0 1 0 0-5.5 2.75 2.75 0 0 0 0 5.5z',
  ],
  // Walking person
  walk: [
    'M13.5 5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
    'M9 21l2.5-6.5L14 17v4',
    'M7 11l3.5-3.5h3l2 3.5 2.5 1',
    'M11.5 14.5l1-7',
  ],
  // Water drop
  refresh: ['M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z', 'M9.5 15a2.5 2.5 0 0 0 2.5 2.5'],
  // House
  chores: ['M3.5 11L12 4l8.5 7', 'M5.5 9.5V20h13V9.5', 'M10 20v-5h4v5'],
};

interface BreakCategoryIconProps {
  category: BreakCategory;
  className?: string;
}

export const BreakCategoryIcon = ({ category, className = 'h-4 w-4' }: BreakCategoryIconProps) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {ICON_PATHS[category].map((d) => (
      <path key={d} d={d} />
    ))}
  </svg>
);
