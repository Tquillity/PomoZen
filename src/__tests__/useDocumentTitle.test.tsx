import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { getDocumentTitle, useDocumentTitle } from '../hooks/useDocumentTitle';
import { useTimeStore } from '../store/useTimeStore';

describe('useDocumentTitle', () => {
  beforeEach(() => {
    useTimeStore.setState({ timeLeft: 1500, isRunning: false, mode: 'pomodoro' });
  });

  it('formats web titles', () => {
    expect(getDocumentTitle(754, true, 'pomodoro', false)).toBe('12:34 | Focusing with PomoZen');
    expect(getDocumentTitle(754, false, 'pomodoro', false)).toContain('PomoZen');
  });

  it('formats desktop window titles', () => {
    expect(getDocumentTitle(754, false, 'pomodoro', true)).toBe('PomoZen');
    expect(getDocumentTitle(754, true, 'pomodoro', true)).toBe('12:34 · Focus');
    expect(getDocumentTitle(300, true, 'short', true)).toBe('05:00 · Short Break');
  });

  it('updates the title on store changes without re-rendering the host', () => {
    let renders = 0;
    renderHook(() => {
      renders += 1;
      useDocumentTitle();
    });
    const initialRenders = renders;

    act(() => {
      useTimeStore.setState({ isRunning: true, timeLeft: 754 });
    });
    expect(document.title).toBe('12:34 | Focusing with PomoZen');

    act(() => {
      useTimeStore.setState({ timeLeft: 753 });
    });
    expect(document.title).toBe('12:33 | Focusing with PomoZen');
    expect(renders).toBe(initialRenders);
  });
});
