import { useTimeStore } from '../../store/useTimeStore';

/** After a Flow session: one click to start the proposed break. */
export const FlowBreakPrompt = () => {
  const minutes = useTimeStore((state) => state.flowBreakProposal);
  const startProposedBreak = useTimeStore((state) => state.startProposedBreak);
  const dismissFlowBreak = useTimeStore((state) => state.dismissFlowBreak);

  return (
    <div role="status" aria-live="polite" className="w-full max-w-md empty:hidden">
      {minutes !== null && (
        <section className="app-surface rounded-[24px] p-4 backdrop-blur-md">
          <p className="app-eyebrow">Nice flow</p>
          <p className="app-body-copy mt-1 text-sm">
            You earned a {minutes}-minute break (one fifth of your focus time).
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void startProposedBreak()}
              className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-(--theme-primary) hover:bg-(--button-light-hover) cursor-pointer"
            >
              Start {minutes}-min break
            </button>
            <button
              type="button"
              onClick={dismissFlowBreak}
              className="rounded-lg bg-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/25 cursor-pointer"
            >
              Not now
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
