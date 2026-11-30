import { afterEach, describe, expect, it } from 'vitest';
import { migrateSettingsState, useSettingsStore } from '../store/useSettingsStore';
import {
  clampLongBreakInterval,
  getCurrentCycleLabel,
  getCurrentScheduleStep,
  getNextCycleLabel,
  getNextScheduledMode,
  getScheduledBreakMode,
  getScheduleSegments,
} from '../utils/timerSchedule';

describe('configurable long-break interval', () => {
  afterEach(() => {
    useSettingsStore.setState({ longBreakInterval: 4 });
  });

  it('defaults to a long break every 4th pomodoro', () => {
    expect(useSettingsStore.getState().longBreakInterval).toBe(4);
    expect(getScheduledBreakMode(3)).toBe('long');
    expect(getScheduleSegments()).toHaveLength(8);
  });

  it('follows the setting for auto-advance and skip', () => {
    useSettingsStore.getState().setLongBreakInterval(2);
    expect(getScheduledBreakMode(0)).toBe('short');
    expect(getScheduledBreakMode(1)).toBe('long');
    expect(getNextScheduledMode('pomodoro', 3)).toBe('long');
    expect(getNextScheduledMode('long', 4)).toBe('pomodoro');

    useSettingsStore.getState().setLongBreakInterval(6);
    expect(getScheduledBreakMode(3)).toBe('short');
    expect(getScheduledBreakMode(5)).toBe('long');
  });

  it('builds the meter segments and labels for the interval', () => {
    const segments = getScheduleSegments(3);
    expect(segments.map((s) => s.shortLabel)).toEqual(['P1', 'B1', 'P2', 'B2', 'P3', 'L']);
    expect(getCurrentScheduleStep('long', 3, 3)).toBe(5);
    expect(getCurrentScheduleStep('pomodoro', 4, 3)).toBe(2);
    expect(getCurrentCycleLabel('pomodoro', 0, 6)).toBe('Pomodoro 1 of 6');
    expect(getCurrentCycleLabel('short', 2, 6)).toBe('Break 2 of 5');
    expect(getNextCycleLabel('pomodoro', 5, 6)).toBe('Long break');
  });

  it('clamps the interval to 2-8', () => {
    const { setLongBreakInterval } = useSettingsStore.getState();
    setLongBreakInterval(1);
    expect(useSettingsStore.getState().longBreakInterval).toBe(2);
    setLongBreakInterval(20);
    expect(useSettingsStore.getState().longBreakInterval).toBe(8);
    expect(clampLongBreakInterval(Number.NaN)).toBe(4);
  });

  it('migrates v6 settings with defaults for the new fields', () => {
    const migrated = migrateSettingsState({ dailyGoalPomodoros: 6 }, 6);
    expect(migrated.longBreakInterval).toBe(4);
    expect(migrated.intentionPromptEnabled).toBe(true);
    expect(migrated.dailyGoalPomodoros).toBe(6);
  });

  it('resets the interval with factory defaults', () => {
    useSettingsStore.getState().setLongBreakInterval(3);
    useSettingsStore.getState().loadFactoryDefaults();
    expect(useSettingsStore.getState().longBreakInterval).toBe(4);
  });
});
