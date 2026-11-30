import { BreakCoach } from './BreakCoach';
import { FlowBreakPrompt } from './FlowBreakPrompt';

/** Contextual cards below the timer controls (Flow break offer, break coaching). */
export const FocusExtras = () => (
  <div className="flex w-full flex-col items-center gap-3 empty:hidden">
    <FlowBreakPrompt />
    <BreakCoach />
  </div>
);
