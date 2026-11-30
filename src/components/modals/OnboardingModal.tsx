import { useState } from 'react';
import { useSettingsStore } from '../../store/useSettingsStore';
import type { ZenTrack } from '../../store/useSettingsStore';
import {
  applyOnboardingChoices,
  ONBOARDING_GOALS,
  ONBOARDING_RHYTHMS,
} from '../../services/onboarding.service';
import type { OnboardingRhythm } from '../../services/onboarding.service';
import { ZEN_TRACK_LABELS } from '../../services/sound.service';
import { cn } from '../../utils/cn';
import { Modal } from '../common/Modal';

const SOUND_OPTIONS: readonly (ZenTrack | null)[] = [null, 'rain', 'forest', 'brown_noise', 'pink_noise'];
const STEP_TITLES = ['Pick a rhythm', 'Set a daily goal', 'Choose a sound'] as const;

const optionClass = (selected: boolean) =>
  cn(
    'flex w-full cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors',
    selected ? 'border-white bg-white/20' : 'border-white/20 bg-black/20 hover:border-white/40'
  );

/** First-run onboarding: 3 short steps, dismissible at any time. */
export const OnboardingModal = () => {
  const completeOnboarding = useSettingsStore((state) => state.completeOnboarding);
  const [step, setStep] = useState(0);
  const [rhythm, setRhythm] = useState<OnboardingRhythm>('classic');
  const [dailyGoal, setDailyGoal] = useState(8);
  const [sound, setSound] = useState<ZenTrack | null>(null);
  const [ticking, setTicking] = useState(false);

  const isLast = step === STEP_TITLES.length - 1;

  const handleNext = () => {
    if (isLast) {
      applyOnboardingChoices({ rhythm, dailyGoal, sound, ticking });
    } else {
      setStep(step + 1);
    }
  };

  return (
    <Modal isOpen onClose={completeOnboarding} title="Welcome to PomoZen">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-white/80">
          Step {step + 1} of {STEP_TITLES.length}: <strong className="text-white">{STEP_TITLES[step]}</strong>.
          Everything stays on this device and can be changed later in Settings.
        </p>

        {step === 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">{STEP_TITLES[0]}</legend>
            {ONBOARDING_RHYTHMS.map((option) => (
              <label key={option.id} className={optionClass(rhythm === option.id)}>
                <input
                  type="radio"
                  name="onboarding-rhythm"
                  value={option.id}
                  checked={rhythm === option.id}
                  onChange={() => setRhythm(option.id)}
                  className="mt-1 accent-white"
                />
                <span>
                  <span className="block font-bold text-white">{option.label}</span>
                  <span className="block text-sm text-white/80">{option.description}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}

        {step === 1 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm text-white/80">
              How many focus sessions would feel good on a typical day?
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ONBOARDING_GOALS.map((goal) => (
                <label key={goal} className={optionClass(dailyGoal === goal)}>
                  <input
                    type="radio"
                    name="onboarding-goal"
                    value={goal}
                    checked={dailyGoal === goal}
                    onChange={() => setDailyGoal(goal)}
                    className="mt-1 accent-white"
                  />
                  <span className="font-bold text-white">{goal}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-3">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm text-white/80">Background sound while you work</legend>
              {SOUND_OPTIONS.map((option) => (
                <label key={option ?? 'none'} className={optionClass(sound === option)}>
                  <input
                    type="radio"
                    name="onboarding-sound"
                    value={option ?? 'none'}
                    checked={sound === option}
                    onChange={() => setSound(option)}
                    className="mt-1 accent-white"
                  />
                  <span className="text-white">{option ? ZEN_TRACK_LABELS[option] : 'Silence'}</span>
                </label>
              ))}
            </fieldset>
            <label className="flex cursor-pointer items-center gap-3 text-sm text-white">
              <input
                type="checkbox"
                checked={ticking}
                onChange={(e) => setTicking(e.target.checked)}
                className="h-4 w-4 accent-white"
              />
              Soft ticking during focus
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={completeOnboarding}
            className="rounded-lg px-3 py-2 text-sm text-white/80 underline hover:text-white cursor-pointer"
          >
            Skip for now
          </button>
          <div className="flex gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="rounded-lg bg-white/10 px-4 py-2 text-white hover:bg-white/20 cursor-pointer"
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="rounded-lg bg-white px-4 py-2 font-semibold text-(--theme-primary) hover:bg-(--button-light-hover) cursor-pointer"
            >
              {isLast ? 'Start focusing' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
