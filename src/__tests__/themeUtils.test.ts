import { describe, it, expect } from 'vitest';
import {
  getContrastRatio,
  getReadableForeground,
  isReadableWithWhiteText,
} from '../utils/themeUtils';
import { DEFAULT_THEME_COLORS } from '../store/useSettingsStore';

describe('themeUtils contrast helpers', () => {
  it('computes WCAG contrast ratios', () => {
    expect(getContrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 0);
    expect(getContrastRatio('#fff', '#fff')).toBeCloseTo(1, 5);
  });

  it('flags the old defaults as failing AA with white text', () => {
    expect(isReadableWithWhiteText('#52a89a')).toBe(false);
    expect(isReadableWithWhiteText('#c15c5c')).toBe(false);
  });

  it('keeps every default theme colour readable with white text', () => {
    for (const color of Object.values(DEFAULT_THEME_COLORS)) {
      expect(getContrastRatio(color, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('picks a dark foreground for light backgrounds', () => {
    expect(getReadableForeground('#f5f5a0')).not.toBe('#ffffff');
    expect(getReadableForeground('#2c5578')).toBe('#ffffff');
  });
});
