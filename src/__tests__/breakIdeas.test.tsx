import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { BreakCoach } from '../components/focus/BreakCoach';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTimeStore } from '../store/useTimeStore';
import { BREAK_CATEGORIES, BREAK_IDEAS, getBreakIdea, getBreakIdeasFor } from '../utils/breakIdeas';
import {
  VOICE_CLIP_TEXT,
  BREATH_PATTERNS,
  buildBreathSchedule,
  clampBreathMinutes,
  clipsForPattern,
  describeRound,
  getBreathPattern,
  orbScaleFor,
  roundsFor,
  withPace,
} from '../utils/breathPatterns';
import { BreakCategorySchema, BreathPatternSchema, SettingsStoreSchema } from '../utils/persistSchemas';

describe('break idea library', () => {
  it('has unique ids and several ideas in every category', () => {
    const ids = BREAK_IDEAS.map((idea) => idea.id);
    expect(new Set(ids).size).toBe(ids.length);
    BREAK_CATEGORIES.filter((c) => c.id !== 'random').forEach((c) => {
      expect(getBreakIdeasFor(c.id, false).length).toBeGreaterThanOrEqual(5);
    });
  });

  it('keeps the schema in sync with the categories and patterns', () => {
    expect([...BreakCategorySchema.options].sort()).toEqual(BREAK_CATEGORIES.map((c) => c.id).sort());
    expect([...BreathPatternSchema.options].sort()).toEqual(BREATH_PATTERNS.map((p) => p.id).sort());
  });

  it('only offers long-break ideas during a long break', () => {
    expect(getBreakIdeasFor('random', false).some((idea) => idea.longOnly)).toBe(false);
    expect(getBreakIdeasFor('random', true).some((idea) => idea.longOnly)).toBe(true);
  });

  it('is deterministic and stays inside the chosen category', () => {
    for (let seed = 0; seed < 30; seed += 1) {
      expect(getBreakIdea('calisthenics', seed)).toBe(getBreakIdea('calisthenics', seed));
      expect(getBreakIdea('calisthenics', seed).category).toBe('calisthenics');
    }
  });

  it('mixes categories when random', () => {
    const categories = new Set(Array.from({ length: 12 }, (_, seed) => getBreakIdea('random', seed).category));
    expect(categories.size).toBeGreaterThanOrEqual(4);
  });

  it('links every guided idea to a real breathing technique', () => {
    const guided = BREAK_IDEAS.filter((idea) => idea.guided);
    expect(new Set(guided.map((idea) => idea.guided)).size).toBe(BREATH_PATTERNS.length);
    guided.forEach((idea) => expect(getBreathPattern(idea.guided!).id).toBe(idea.guided));
  });
});

describe('breathing patterns', () => {
  it('turns 1-5 minutes into whole rounds close to the chosen length', () => {
    const box = getBreathPattern('box');
    expect([1, 2, 3, 4, 5].map((m) => roundsFor(box, m))).toEqual([4, 8, 11, 15, 19]);
    BREATH_PATTERNS.forEach((pattern) => {
      [1, 3, 5].forEach((minutes) => {
        const { totalSeconds } = buildBreathSchedule(pattern, minutes, 0);
        expect(Math.abs(totalSeconds - minutes * 60)).toBeLessThanOrEqual(30);
      });
    });
  });

  it('clamps the length to 1-5 minutes', () => {
    expect(clampBreathMinutes(0)).toBe(1);
    expect(clampBreathMinutes(9)).toBe(5);
    expect(clampBreathMinutes(Number.NaN)).toBe(1);
  });

  it('schedules intro, every phase of every round, then the outro', () => {
    const box = getBreathPattern('box');
    const schedule = buildBreathSchedule(box, 1, 6);
    expect(schedule.events[0]).toMatchObject({ kind: 'intro', at: 0, clip: 'box-intro' });
    expect(schedule.events[1]).toMatchObject({ kind: 'phase', at: 6, clip: 'breathe-in', round: 1 });
    expect(schedule.events).toHaveLength(1 + 4 * 4 + 1);
    expect(schedule.events.at(-1)).toMatchObject({ kind: 'outro', at: 6 + 64, clip: 'finish' });
  });

  it('has text for every clip a pattern uses', () => {
    BREATH_PATTERNS.forEach((pattern) =>
      clipsForPattern(pattern).forEach((clip) => expect(VOICE_CLIP_TEXT[clip]).toBeTruthy())
    );
  });
});

describe('breathing pace', () => {
  it('scales every phase and keeps the ratios', () => {
    const box = getBreathPattern('box');
    expect(withPace(box, 1.5).phases.map((p) => p.seconds)).toEqual([6, 6, 6, 6]);
    expect(withPace(box, 0.75).phases.map((p) => p.seconds)).toEqual([3, 3, 3, 3]);
    expect(withPace(getBreathPattern('478'), 1.25).phases.map((p) => p.seconds)).toEqual([5, 8.75, 10]);
  });

  it('never makes a phase shorter than its clip needs', () => {
    const fast = withPace(getBreathPattern('energize'), 0.75, () => 1.4);
    fast.phases.forEach((p) => expect(p.seconds).toBeGreaterThanOrEqual(1.5));
  });

  it('clamps out-of-range paces and keeps fewer rounds at a slower pace', () => {
    const box = getBreathPattern('box');
    expect(withPace(box, 9).phases[0].seconds).toBe(6);
    expect(roundsFor(withPace(box, 1.5), 3)).toBeLessThan(roundsFor(box, 3));
  });

  it('describes one round', () => {
    expect(describeRound(getBreathPattern('box'))).toBe('Breathe in 4 s · Hold 4 s · Breathe out 4 s · Hold 4 s');
    expect(describeRound(getBreathPattern('energize'))).toContain('×8');
  });

  it('gives the circle a target for every moving phase', () => {
    BREATH_PATTERNS.forEach((pattern) =>
      pattern.phases.forEach((phase) => {
        const scale = orbScaleFor(phase);
        if (phase.motion === 'still') expect(scale).toBeNull();
        else expect(scale).toBeGreaterThanOrEqual(0.5);
      })
    );
  });
});

describe('break coach card', () => {
  beforeEach(() => {
    localStorage.clear();
    useSettingsStore.setState({ breakCoachingEnabled: true, breakIdeaCategory: 'random', breathMinutes: 1 });
    useTimeStore.setState({ mode: 'short', pomodorosCompleted: 2 });
  });

  it('switches category from the dropdown and saves the choice', () => {
    render(<BreakCoach />);
    const picker = screen.getByRole('combobox', { name: /type of break ideas/i });
    fireEvent.click(picker);
    fireEvent.click(screen.getByRole('option', { name: /calisthenics/i }));
    expect(useSettingsStore.getState().breakIdeaCategory).toBe('calisthenics');
    const titles = getBreakIdeasFor('calisthenics', false).map((idea) => idea.title);
    const heading = screen.getByRole('heading', { level: 2 }).textContent;
    expect(titles).toContain(heading);
  });

  it('supports the keyboard in the dropdown', () => {
    render(<BreakCoach />);
    const picker = screen.getByRole('combobox', { name: /type of break ideas/i });
    fireEvent.keyDown(picker, { key: 'ArrowDown' });
    expect(picker).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(picker, { key: 'End' });
    fireEvent.keyDown(picker, { key: 'Enter' });
    expect(useSettingsStore.getState().breakIdeaCategory).toBe('chores');
    expect(picker).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows another idea on request', () => {
    useSettingsStore.setState({ breakIdeaCategory: 'eyes' });
    render(<BreakCoach />);
    const first = screen.getByRole('heading', { level: 2 }).textContent;
    fireEvent.click(screen.getByRole('button', { name: /another idea/i }));
    expect(screen.getByRole('heading', { level: 2 }).textContent).not.toBe(first);
  });

  it('swaps the breathing button for the new category\'s guide when the category changes', () => {
    useSettingsStore.setState({ breakIdeaCategory: 'breathwork' });
    render(<BreakCoach />);
    expect(screen.getByRole('button', { name: /start guided breathing/i })).toBeInTheDocument();
    act(() => useSettingsStore.setState({ breakIdeaCategory: 'mindfulness' }));
    expect(screen.queryByRole('button', { name: /start guided breathing|breathe with me/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /guide me/i })).toBeInTheDocument();
  });

  it('opens guided breathing with a 1-5 minute choice and starts it', async () => {
    useSettingsStore.setState({ breakIdeaCategory: 'breathwork' });
    render(<BreakCoach />);
    fireEvent.click(screen.getByRole('button', { name: /start guided breathing/i }));
    fireEvent.click(screen.getByRole('radio', { name: '3 min' }));
    expect(useSettingsStore.getState().breathMinutes).toBe(3);
    fireEvent.click(screen.getByRole('button', { name: /^start /i }));
    expect(await screen.findByRole('button', { name: /stop breathing exercise/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /stop breathing exercise/i }));
    expect(screen.getByRole('radio', { name: '3 min' })).toBeInTheDocument();
  });
});

describe('settings persistence', () => {
  it('accepts the new break and breathing settings and rejects bad values', () => {
    const ok = SettingsStoreSchema.safeParse({
      breakIdeaCategory: 'mobility',
      breathMinutes: 5,
      breathVoice: 'male',
      breathPattern: '478',
      breathBackground: 'rain',
      breathVoiceEnabled: false,
    });
    expect(ok.success).toBe(true);
    expect(SettingsStoreSchema.safeParse({ breathMinutes: 9 }).success).toBe(false);
    expect(SettingsStoreSchema.safeParse({ breakIdeaCategory: 'nope' }).success).toBe(false);
  });

  it('saves the pace per technique', () => {
    useSettingsStore.getState().setBreathPace('box', 1.25);
    useSettingsStore.getState().setBreathPace('478', 0.75);
    expect(useSettingsStore.getState().breathPace).toMatchObject({ box: 1.25, '478': 0.75 });
    const stored = JSON.parse(localStorage.getItem('pomo-settings-storage') ?? '{}');
    expect(stored.state.breathPace).toMatchObject({ box: 1.25, '478': 0.75 });
    expect(SettingsStoreSchema.safeParse({ breathPace: { box: 3 } }).success).toBe(false);
  });

  it('clamps breath minutes in the store', () => {
    useSettingsStore.getState().setBreathMinutes(12);
    expect(useSettingsStore.getState().breathMinutes).toBe(5);
  });
});
