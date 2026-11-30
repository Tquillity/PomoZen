import { useIntentionStore } from '../../store/useIntentionStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useTaskStore } from '../../store/useTaskStore';
import { useTimeStore } from '../../store/useTimeStore';
import { useIntentionSync } from '../../hooks/useIntentionSync';
import { playClick } from '../../services/sound.service';
import { INTENTION_MAX_LENGTH } from '../../utils/persistSchemas';
import { isFocusMode } from '../../types';

export const INTENTION_INPUT_ID = 'session-intention-input';

/**
 * "What will you do?" before a focus session (pomodoro or Flow), and the locked-in intention
 * shown under the timer while the session runs.
 */
export const IntentionPrompt = () => {
  useIntentionSync();

  const enabled = useSettingsStore((state) => state.intentionPromptEnabled);
  const isAudioUnlocked = useSettingsStore((state) => state.isAudioUnlocked);
  const unlockAudio = useSettingsStore((state) => state.unlockAudio);
  const mode = useTimeStore((state) => state.mode);
  const isRunning = useTimeStore((state) => state.isRunning);
  const startTimer = useTimeStore((state) => state.startTimer);
  const draft = useIntentionStore((state) => state.draft);
  const currentIntention = useIntentionStore((state) => state.currentIntention);
  const setDraft = useIntentionStore((state) => state.setDraft);
  const activeTitle = useTaskStore(
    (state) => state.tasks.find((t) => t.id === state.activeTaskId)?.title ?? ''
  );

  if (!enabled) return null;

  if (currentIntention) {
    return (
      <div className="w-full max-w-md text-center px-3 -mt-1 mb-2" role="status">
        <span className="app-eyebrow block">Intention</span>
        <p className="mt-1 text-lg sm:text-xl font-semibold text-white wrap-break-word">
          {currentIntention}
        </p>
      </div>
    );
  }

  if (!isFocusMode(mode) || isRunning) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAudioUnlocked) unlockAudio();
    playClick();
    startTimer();
  };

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-sm px-3 -mt-1 mb-2">
      <label htmlFor={INTENTION_INPUT_ID} className="app-eyebrow block text-center mb-1">
        What will you do?
      </label>
      <input
        id={INTENTION_INPUT_ID}
        name="session-intention"
        autoComplete="off"
        value={draft}
        maxLength={INTENTION_MAX_LENGTH}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur();
        }}
        placeholder={activeTitle || 'Optional: one clear next step'}
        aria-describedby={`${INTENTION_INPUT_ID}-hint`}
        className="w-full bg-black/20 text-white text-center placeholder-white/60 px-3.5 py-2 rounded-xl text-sm border border-white/5 focus:border-white/25 focus:outline-none focus:bg-black/35 transition-all"
      />
      <p id={`${INTENTION_INPUT_ID}-hint`} className="sr-only">
        {mode === 'flow'
          ? 'Optional. Press Enter to start the Flow session.'
          : 'Optional. Press Enter to start the focus session.'}
        {activeTitle ? ` Leave empty to use the active task: ${activeTitle}.` : ''}
      </p>
    </form>
  );
};
