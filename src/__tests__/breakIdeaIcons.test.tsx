import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BreakIdeaIcon } from '../components/focus/BreakIdeaIcon';
import { BREAK_IDEA_ICON_PATHS } from '../utils/breakIdeaIcons';
import { BREAK_IDEAS } from '../utils/breakIdeas';

describe('break idea icons', () => {
  it('has an icon for every break idea and none for unknown ideas', () => {
    const ideaIds = BREAK_IDEAS.map((idea) => idea.id).sort();
    expect(Object.keys(BREAK_IDEA_ICON_PATHS).sort()).toEqual(ideaIds);
  });

  it('uses only valid, non-empty path data', () => {
    for (const [id, paths] of Object.entries(BREAK_IDEA_ICON_PATHS)) {
      expect(paths.length, id).toBeGreaterThan(0);
      for (const d of paths) expect(d, id).toMatch(/^M[-\d.\sMmLlHhVvCcSsQqTtAaZz]+$/);
    }
  });

  it('gives different ideas different icons', () => {
    const shapes = Object.values(BREAK_IDEA_ICON_PATHS).map((paths) => paths.join('|'));
    expect(new Set(shapes).size).toBe(shapes.length);
  });

  it('renders the idea icon, and falls back to the category icon', () => {
    const { container, rerender } = render(<BreakIdeaIcon idea={{ id: 'squats', category: 'calisthenics' }} />);
    expect(container.querySelector('[data-break-idea-icon="squats"]')).not.toBeNull();

    rerender(<BreakIdeaIcon idea={{ id: 'not-an-idea', category: 'calisthenics' }} />);
    expect(container.querySelector('[data-break-idea-icon]')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
  });
});
