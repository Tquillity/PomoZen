import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  useSettingsStore,
  DEFAULT_THEME_COLORS,
  migrateLegacyThemeColors,
} from '../store/useSettingsStore';

// Mock Notification API
const mockNotification = {
  requestPermission: vi.fn(() => Promise.resolve('granted')),
  permission: 'default'
};

Object.defineProperty(window, 'Notification', {
  writable: true,
  configurable: true,
  value: mockNotification
});

describe('useSettingsStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSettingsStore.setState({
      durations: { pomodoro: 25, short: 5, long: 15 },
      themeColors: { pomodoro: '#a84b4b', short: '#2a7266', long: '#2c5578', flow: '#5b4a8a' },
      dailyGoalPomodoros: 8,
      autoStartBreaks: false,
      autoStartPomodoros: false,
      soundEnabled: true,
      isFocusMode: false,
      zenModeEnabled: false,
      zenTrack: 'rain',
      zenVolume: 0.5,
      zenStrategy: 'always',
      presets: [],
      isAudioUnlocked: false,
      notificationsEnabled: false
    });
  });

  describe('updateDuration', () => {
    it('should update duration for a mode', () => {
      const { updateDuration } = useSettingsStore.getState();
      updateDuration('pomodoro', 30);
      
      expect(useSettingsStore.getState().durations.pomodoro).toBe(30);
    });

    it('should update duration even if value is out of range (UI clamps values)', () => {
      const { updateDuration } = useSettingsStore.getState();
      
      updateDuration('pomodoro', 100);
      expect(useSettingsStore.getState().durations.pomodoro).toBe(100);
    });
  });

  describe('setThemeColor', () => {
    it('should update theme color for a mode', () => {
      const { setThemeColor } = useSettingsStore.getState();
      setThemeColor('pomodoro', '#ff0000');
      
      expect(useSettingsStore.getState().themeColors.pomodoro).toBe('#ff0000');
    });
  });

  describe('resetThemeColors', () => {
    it('should reset to default theme colors', () => {
      useSettingsStore.setState({
        themeColors: { pomodoro: '#ff0000', short: '#00ff00', long: '#0000ff', flow: '#123456' }
      });
      
      const { resetThemeColors } = useSettingsStore.getState();
      resetThemeColors();
      
      expect(useSettingsStore.getState().themeColors).toEqual({
        pomodoro: '#a84b4b',
        short: '#2a7266',
        long: '#2c5578',
        flow: '#5b4a8a'
      });
    });
  });

  describe('toggles', () => {
    it('should toggle autoStartBreaks', () => {
      const { toggleAutoStartBreaks } = useSettingsStore.getState();
      toggleAutoStartBreaks();
      
      expect(useSettingsStore.getState().autoStartBreaks).toBe(true);
    });

    it('should toggle autoStartPomodoros', () => {
      const { toggleAutoStartPomodoros } = useSettingsStore.getState();
      toggleAutoStartPomodoros();

      expect(useSettingsStore.getState().autoStartPomodoros).toBe(true);
    });

    it('should toggle soundEnabled', () => {
      const { toggleSound } = useSettingsStore.getState();
      toggleSound();
      
      expect(useSettingsStore.getState().soundEnabled).toBe(false);
    });

    it('should toggle focusMode', () => {
      const { toggleFocusMode } = useSettingsStore.getState();
      toggleFocusMode();
      
      expect(useSettingsStore.getState().isFocusMode).toBe(true);
    });

    it('should toggle zenMode', () => {
      const { toggleZenMode } = useSettingsStore.getState();
      toggleZenMode();
      
      expect(useSettingsStore.getState().zenModeEnabled).toBe(true);
    });
  });

  describe('daily goal', () => {
    it('should update and clamp the daily goal', () => {
      const { setDailyGoalPomodoros } = useSettingsStore.getState();

      setDailyGoalPomodoros(12);
      expect(useSettingsStore.getState().dailyGoalPomodoros).toBe(12);

      setDailyGoalPomodoros(0);
      expect(useSettingsStore.getState().dailyGoalPomodoros).toBe(1);
    });
  });

  describe('zen settings', () => {
    it('should set zen track', () => {
      const { setZenTrack } = useSettingsStore.getState();
      setZenTrack('forest');
      
      expect(useSettingsStore.getState().zenTrack).toBe('forest');
    });

    it('should set zen volume', () => {
      const { setZenVolume } = useSettingsStore.getState();
      setZenVolume(0.8);
      
      expect(useSettingsStore.getState().zenVolume).toBe(0.8);
    });

    it('should set zen strategy', () => {
      const { setZenStrategy } = useSettingsStore.getState();
      setZenStrategy('break_only');
      
      expect(useSettingsStore.getState().zenStrategy).toBe('break_only');
    });
  });

  describe('presets', () => {
    it('should add a preset', () => {
      const { addPreset } = useSettingsStore.getState();
      addPreset('My Preset');
      
      const presets = useSettingsStore.getState().presets;
      expect(presets).toHaveLength(1);
      expect(presets[0].name).toBe('My Preset');
      expect(presets[0].id).toBeDefined();
    });

    it('should delete a preset', () => {
      const { addPreset, deletePreset } = useSettingsStore.getState();
      addPreset('Preset 1');
      const presetId = useSettingsStore.getState().presets[0].id;
      
      deletePreset(presetId);
      
      expect(useSettingsStore.getState().presets).toHaveLength(0);
    });

    it('should load a preset', () => {
      const { addPreset, loadPreset } = useSettingsStore.getState();
      addPreset('My Preset');
      const presetId = useSettingsStore.getState().presets[0].id;
      
      // Change settings
      useSettingsStore.setState({ durations: { pomodoro: 30, short: 10, long: 20 } });
      
      loadPreset(presetId);
      
      const state = useSettingsStore.getState();
      expect(state.durations.pomodoro).toBe(25); // Should be restored from preset
    });
  });

  describe('loadFactoryDefaults', () => {
    it('should reset to factory defaults', () => {
      useSettingsStore.setState({
        durations: { pomodoro: 30, short: 10, long: 20 },
        themeColors: { pomodoro: '#ff0000', short: '#00ff00', long: '#0000ff', flow: '#123456' },
        zenTrack: 'forest',
        zenVolume: 0.8,
        zenStrategy: 'break_only',
        dailyGoalPomodoros: 12,
        autoStartBreaks: true,
        autoStartPomodoros: true,
        soundEnabled: false,
        zenModeEnabled: true
      });
      
      const { loadFactoryDefaults } = useSettingsStore.getState();
      loadFactoryDefaults();
      
      const state = useSettingsStore.getState();
      expect(state.durations).toEqual({ pomodoro: 25, short: 5, long: 15 });
      expect(state.themeColors).toEqual({
        pomodoro: '#a84b4b',
        short: '#2a7266',
        long: '#2c5578',
        flow: '#5b4a8a'
      });
      expect(state.zenTrack).toBe('rain');
      expect(state.zenVolume).toBe(0.5);
      expect(state.zenStrategy).toBe('always');
      expect(state.dailyGoalPomodoros).toBe(8);
      expect(state.autoStartBreaks).toBe(false);
      expect(state.autoStartPomodoros).toBe(false);
      expect(state.soundEnabled).toBe(true);
      expect(state.zenModeEnabled).toBe(false);
    });
  });

  describe('toggleNotifications', () => {
    it('should request permission if not set', async () => {
      mockNotification.permission = 'default';
      const { toggleNotifications } = useSettingsStore.getState();
      
      await toggleNotifications();
      
      expect(mockNotification.requestPermission).toHaveBeenCalled();
    });

    it('should disable if permission is denied', () => {
      mockNotification.permission = 'denied';
      const { toggleNotifications } = useSettingsStore.getState();
      
      toggleNotifications();
      
      expect(useSettingsStore.getState().notificationsEnabled).toBe(false);
    });

    it('should handle missing Notification API', () => {
      const originalNotification = window.Notification;
      // @ts-expect-error - testing missing API
      delete window.Notification;
      
      const { toggleNotifications } = useSettingsStore.getState();
      toggleNotifications();
      
      expect(useSettingsStore.getState().notificationsEnabled).toBe(false);
      
      window.Notification = originalNotification;
    });
  });

  describe('unlockAudio', () => {
    it('should unlock audio', () => {
      const { unlockAudio } = useSettingsStore.getState();
      unlockAudio();
      
      expect(useSettingsStore.getState().isAudioUnlocked).toBe(true);
    });
  });

  describe('theme colour migration', () => {
    it('replaces legacy default colours with the AA-compliant defaults', () => {
      expect(
        migrateLegacyThemeColors({ pomodoro: '#C15C5C', short: '#52a89a', long: '#2c5578' })
      ).toEqual({
        pomodoro: DEFAULT_THEME_COLORS.pomodoro,
        short: DEFAULT_THEME_COLORS.short,
        long: DEFAULT_THEME_COLORS.long,
      });
    });

    it('leaves customised colours alone', () => {
      expect(
        migrateLegacyThemeColors({ pomodoro: '#ff0000', short: '#52a89a', long: '#123456' })
      ).toEqual({ pomodoro: '#ff0000', short: DEFAULT_THEME_COLORS.short, long: '#123456' });
    });

    it('runs from the persist migrate step for v5 state', () => {
      const migrate = useSettingsStore.persist.getOptions().migrate!;
      const result = migrate(
        { themeColors: { pomodoro: '#c15c5c', short: '#00ff00', long: '#2c5578' } },
        5
      ) as { themeColors: Record<string, string> };
      expect(result.themeColors).toEqual({
        pomodoro: DEFAULT_THEME_COLORS.pomodoro,
        short: '#00ff00',
        long: '#2c5578',
      });
    });
  });
});
