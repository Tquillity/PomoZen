/**
 * @fileoverview Applies the choices made in the first-run onboarding dialog.
 * @module onboarding.service
 */

import { useSettingsStore } from '../store/useSettingsStore';
import type { ZenTrack } from '../store/useSettingsStore';
import { useTimeStore } from '../store/useTimeStore';

export type OnboardingRhythm = 'classic' | 'deep' | 'flow';

export interface OnboardingChoices {
  rhythm: OnboardingRhythm;
  dailyGoal: number;
  /** Ambient track to turn on, or null for silence. */
  sound: ZenTrack | null;
  ticking: boolean;
}

export const ONBOARDING_RHYTHMS: readonly { id: OnboardingRhythm; label: string; description: string }[] = [
  { id: 'classic', label: '25 / 5', description: 'Classic Pomodoro: 25 minutes of focus, 5 minute breaks.' },
  { id: 'deep', label: '50 / 10', description: 'Deep work: 50 minutes of focus, 10 minute breaks.' },
  { id: 'flow', label: 'Flow', description: 'Count up while you work; take a break sized to your effort.' },
];

export const ONBOARDING_GOALS: readonly number[] = [4, 6, 8, 10];

export const applyOnboardingChoices = (choices: OnboardingChoices) => {
  const settings = useSettingsStore.getState();

  if (choices.rhythm === 'deep') {
    settings.updateDuration('pomodoro', 50);
    settings.updateDuration('short', 10);
    settings.updateDuration('long', 30);
  } else if (choices.rhythm === 'classic') {
    settings.updateDuration('pomodoro', 25);
    settings.updateDuration('short', 5);
    settings.updateDuration('long', 15);
  }

  settings.setDailyGoalPomodoros(choices.dailyGoal);

  if (choices.sound) {
    settings.setZenTrack(choices.sound);
    if (!useSettingsStore.getState().zenModeEnabled) settings.toggleZenMode();
  }
  if (choices.ticking !== useSettingsStore.getState().tickingEnabled) settings.toggleTicking();

  const time = useTimeStore.getState();
  const targetMode = choices.rhythm === 'flow' ? 'flow' : 'pomodoro';
  if (!time.isRunning && time.mode !== targetMode) time.setMode(targetMode);

  settings.completeOnboarding();
};
