import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BreakCoach } from '../components/focus/BreakCoach';
import * as breathClips from '../utils/breathClips';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTimeStore } from '../store/useTimeStore';
import { BREAK_IDEAS } from '../utils/breakIdeas';
import { buildBreathSchedule, clipsForPattern, routineAsPattern, VOICE_CLIP_TEXT, withPace } from '../utils/breathPatterns';
import { GUIDED_ROUTINES, getGuidedRoutine } from '../utils/guidedRoutines';
import { SettingsStoreSchema } from '../utils/persistSchemas';

describe('guided routines', () => {
  it('guides real break ideas and has text for every clip', () => {
    GUIDED_ROUTINES.forEach((routine) => {
      expect(BREAK_IDEAS.some((idea) => idea.id === routine.id), routine.id).toBe(true);
      clipsForPattern(routineAsPattern(routine)).forEach((clip) => expect(VOICE_CLIP_TEXT[clip]).toBeTruthy());
    });
  });

  it('plays each routine once, whatever the breathing length', () => {
    const squats = routineAsPattern(getGuidedRoutine('squats')!);
    expect(buildBreathSchedule(squats, 5).rounds).toBe(1);
    expect(buildBreathSchedule(squats, 1).totalSeconds).toBe(buildBreathSchedule(squats, 5).totalSeconds);
  });

  it('counts every rep on the first half of the rep', () => {
    const squats = routineAsPattern(getGuidedRoutine('squats')!);
    const counts = buildBreathSchedule(squats, 1).events.filter((e) => e.clip === 'n12');
    expect(counts).toHaveLength(2); // two sets of twelve
  });

  it('places cues inside their step: halfway and five seconds before the end', () => {
    const plank = routineAsPattern(getGuidedRoutine('plank')!);
    const schedule = buildBreathSchedule(plank, 1, 10);
    expect(schedule.events.find((e) => e.kind === 'phase')!.phase!.label).toBe('Get into position');
    const firstHold = schedule.events.find((e) => e.clip === 'go')!;
    const halfway = schedule.events.find((e) => e.clip === 'halfway')!;
    const fiveLeft = schedule.events.find((e) => e.clip === 'five-left')!;
    expect(halfway.at - firstHold.at).toBe(15);
    expect(fiveLeft.at - firstHold.at).toBe(25);
    expect(schedule.events.map((e) => e.at)).toEqual([...schedule.events.map((e) => e.at)].sort((a, b) => a - b));
  });

  it('moves cues with the pace', () => {
    const neck = withPace(routineAsPattern(getGuidedRoutine('neck-release')!), 1.5);
    const schedule = buildBreathSchedule(neck, 1, 10);
    const firstHold = schedule.events.find((e) => e.clip === 'right-side')!;
    expect(schedule.events.find((e) => e.clip === 'halfway')!.at - firstHold.at).toBe(22.5);
  });

  it('keeps holds the intro announces ("two holds of thirty seconds") at every pace', () => {
    [0.75, 1.5].forEach((pace) => {
      const plank = withPace(routineAsPattern(getGuidedRoutine('plank')!), pace);
      expect(plank.phases.filter((p) => p.label === 'Hold').map((p) => p.seconds)).toEqual([30, 30]);
    });
  });

  it('keeps fixed steps (like "Switch sides") at their length', () => {
    const neck = withPace(routineAsPattern(getGuidedRoutine('neck-release')!), 0.75);
    expect(neck.phases.find((p) => p.label === 'Switch sides')!.seconds).toBe(5);
  });
});

describe('guided routine on the break card', () => {
  beforeEach(() => {
    localStorage.clear();
    useSettingsStore.setState({ breakCoachingEnabled: true, breakIdeaCategory: 'calisthenics', routinePace: {} });
    useTimeStore.setState({ mode: 'short', pomodorosCompleted: 0 });
  });

  it('hides "Guide me" until the routine\'s voice clips are bundled', () => {
    vi.spyOn(breathClips, 'hasBreathClips').mockReturnValue(false);
    render(<BreakCoach />);
    expect(screen.queryByRole('button', { name: /guide me/i })).not.toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('offers "Guide me", saves the pace per routine and starts', async () => {
    vi.spyOn(breathClips, 'hasBreathClips').mockReturnValue(true);
    render(<BreakCoach />);
    fireEvent.click(screen.getByRole('button', { name: /guide me/i }));
    fireEvent.click(screen.getByRole('radio', { name: 'Slower' }));
    const id = BREAK_IDEAS.filter((i) => i.category === 'calisthenics')[0].id;
    expect(useSettingsStore.getState().routinePace).toEqual({ [id]: 1.25 });
    fireEvent.click(screen.getByRole('button', { name: /start guided session/i }));
    expect(await screen.findByRole('button', { name: /stop guided session/i })).toBeInTheDocument();
  });

  it('persists routine pace and rejects bad values', () => {
    expect(SettingsStoreSchema.safeParse({ routinePace: { squats: 1.5, palming: 0.75 } }).success).toBe(true);
    expect(SettingsStoreSchema.safeParse({ routinePace: { squats: 4 } }).success).toBe(false);
    // An unknown routine id (e.g. from a newer version) is dropped, not fatal.
    const unknown = SettingsStoreSchema.safeParse({ routinePace: { nope: 1, squats: 1.25 } });
    expect(unknown.success).toBe(true);
    expect(unknown.data?.routinePace).toEqual({ squats: 1.25 });
  });
});
