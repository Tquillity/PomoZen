import { BreakCoach } from './BreakCoach';
import { FlowBreakPrompt } from './FlowBreakPrompt';

interface FocusExtrasProps {
  /** On wide screens the break card is its own movable block, so it is left out here. */
  includeBreakCoach?: boolean;
}

/** Contextual cards below the timer controls (Flow break offer, break coaching). */
export const FocusExtras = ({ includeBreakCoach = true }: FocusExtrasProps) => (
  <div className="flex w-full flex-col items-center gap-3 empty:hidden">
    <FlowBreakPrompt />
    {includeBreakCoach && <BreakCoach />}
  </div>
);
