import { useSettingsStore } from '../../store/useSettingsStore';
import { cn } from '../../utils/cn';
import { MAX_LONG_BREAK_INTERVAL, MIN_LONG_BREAK_INTERVAL } from '../../utils/timerSchedule';

const INTERVAL_OPTIONS = Array.from(
  { length: MAX_LONG_BREAK_INTERVAL - MIN_LONG_BREAK_INTERVAL + 1 },
  (_, index) => MIN_LONG_BREAK_INTERVAL + index
);

/** Session rhythm settings: long-break interval and the intention prompt. */
export const PlannerSettings = () => {
  const longBreakInterval = useSettingsStore((state) => state.longBreakInterval);
  const setLongBreakInterval = useSettingsStore((state) => state.setLongBreakInterval);
  const intentionPromptEnabled = useSettingsStore((state) => state.intentionPromptEnabled);
  const toggleIntentionPrompt = useSettingsStore((state) => state.toggleIntentionPrompt);

  return (
    <div className="app-modal-section app-subsurface rounded-[24px] p-4 sm:p-5">
      <h3 className="app-modal-section-title">Session Rhythm</h3>

      <div className="flex justify-between items-center gap-4 rounded-xl bg-black/20 px-3 py-2.5">
        <label htmlFor="long-break-interval" className="font-medium text-white">
          Long break after
        </label>
        <select
          id="long-break-interval"
          name="long-break-interval"
          value={longBreakInterval}
          onChange={(e) => setLongBreakInterval(parseInt(e.target.value, 10))}
          aria-describedby="long-break-interval-hint"
          className="border border-white/20 bg-black/20 text-white rounded-xl px-3 py-2 focus:ring-2 focus:ring-white/50 focus:outline-none"
        >
          {INTERVAL_OPTIONS.map((value) => (
            <option key={value} value={value} className="bg-(--surface-menu) text-white">
              {value} pomodoros
            </option>
          ))}
        </select>
      </div>
      <p id="long-break-interval-hint" className="text-xs text-white/80 -mt-1 px-1">
        How many focus sessions come before a long break.
      </p>

      <div className="flex justify-between items-center gap-4 rounded-xl bg-black/20 px-3 py-2.5">
        <label htmlFor="toggle-intention-prompt" className="font-medium text-white">
          Ask &ldquo;What will you do?&rdquo;
        </label>
        <button
          id="toggle-intention-prompt"
          onClick={toggleIntentionPrompt}
          className={cn(
            'w-12 h-6 rounded-full transition-colors relative cursor-pointer shrink-0',
            intentionPromptEnabled ? 'bg-(--toggle-on)' : 'bg-(--toggle-off)'
          )}
          aria-pressed={intentionPromptEnabled}
          aria-label="Toggle intention prompt"
        >
          <div
            className={cn(
              'w-4 h-4 bg-white rounded-full absolute top-1 transition-transform',
              intentionPromptEnabled ? 'left-7' : 'left-1'
            )}
          />
        </button>
      </div>
    </div>
  );
};
