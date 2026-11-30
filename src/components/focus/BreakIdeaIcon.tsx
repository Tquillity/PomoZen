import { BREAK_IDEA_ICON_PATHS } from '../../utils/breakIdeaIcons';
import type { BreakIdea } from '../../utils/breakIdeas';
import { BreakCategoryIcon } from './BreakCategoryIcon';

interface BreakIdeaIconProps {
  idea: Pick<BreakIdea, 'id' | 'category'>;
  className?: string;
}

/** Icon for a single break idea; falls back to its category icon. */
export const BreakIdeaIcon = ({ idea, className = 'h-4 w-4' }: BreakIdeaIconProps) => {
  const paths = BREAK_IDEA_ICON_PATHS[idea.id];
  if (!paths) return <BreakCategoryIcon category={idea.category} className={className} />;

  return (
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
      data-break-idea-icon={idea.id}
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
};
