import { useTimeStore } from '../../store/useTimeStore';

/**
 * Shown when the timer worker died and could not be recovered automatically.
 * Retry recreates the worker and resumes the session from its end time.
 */
export const TimerErrorBanner = () => {
  const workerError = useTimeStore((state) => state.workerError);
  const retryWorker = useTimeStore((state) => state.retryWorker);

  if (!workerError) {
    return null;
  }

  return (
    <div
      role="alert"
      className="w-full max-w-md flex flex-col sm:flex-row items-center gap-3 rounded-xl border border-(--surface-border) bg-(--surface-panel) px-4 py-3 text-sm text-white shadow-xl"
    >
      <p className="flex-1 text-center sm:text-left">{workerError}</p>
      <button
        type="button"
        onClick={() => void retryWorker()}
        className="shrink-0 rounded-lg bg-white px-4 py-2 font-bold text-(--theme-primary) cursor-pointer transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        Retry
      </button>
    </div>
  );
};
