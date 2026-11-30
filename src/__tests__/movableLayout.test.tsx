import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LayoutLockButton } from '../components/layout/LayoutLockButton';
import { MovableBlock } from '../components/layout/MovableBlock';
import { useLayoutStore } from '../store/useLayoutStore';

const mockMatchMedia = (matches: boolean) => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
};

describe('movable layout', () => {
  beforeEach(() => {
    localStorage.clear();
    useLayoutStore.setState({ locked: true, goalDocked: false, offsets: {} });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('keeps saved positions after a reload when only some blocks moved', async () => {
    localStorage.setItem(
      'pomo-layout-storage',
      JSON.stringify({ state: { locked: false, goalDocked: true, offsets: { right: { x: -40, y: 12 }, breakIdea: { x: 5, y: 6 } } }, version: 1 })
    );
    await useLayoutStore.persist.rehydrate();
    expect(useLayoutStore.getState()).toMatchObject({
      locked: false,
      goalDocked: true,
      offsets: { right: { x: -40, y: 12 }, breakIdea: { x: 5, y: 6 } },
    });
  });

  it('store: docking clears the goal offset and reset undocks', () => {
    const s = useLayoutStore.getState();
    s.setOffset('left', { x: 10.4, y: -20.6 });
    s.setOffset('right', { x: 5, y: 5 });
    expect(useLayoutStore.getState().offsets.left).toEqual({ x: 10, y: -21 });
    s.setGoalDocked(true);
    expect(useLayoutStore.getState().offsets.left).toBeUndefined();
    expect(useLayoutStore.getState().offsets.right).toEqual({ x: 5, y: 5 });
    s.resetLayout();
    expect(useLayoutStore.getState()).toMatchObject({ goalDocked: false, offsets: {} });
  });

  it('shows no lock button or handles on narrow screens', () => {
    mockMatchMedia(false);
    useLayoutStore.setState({ locked: false, offsets: { center: { x: 50, y: 0 } } });
    const { container } = render(
      <>
        <LayoutLockButton />
        <MovableBlock id="center" label="Timer"><p>timer</p></MovableBlock>
      </>
    );
    expect(screen.queryByRole('button', { name: /lock layout/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /move timer/i })).toBeNull();
    expect((container.querySelector('[data-layout-block="center"]') as HTMLElement).style.transform).toBe('');
  });

  it('lock button toggles handles; arrow keys move an unlocked block', () => {
    mockMatchMedia(true);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const isMain = this.tagName === 'MAIN';
      // Like a browser, the block's rect includes its translate.
      const m = /translate\((-?\d+)px, (-?\d+)px\)/.exec((this as HTMLElement).style?.transform ?? '');
      const dx = m ? Number(m[1]) : 0;
      const dy = m ? Number(m[2]) : 0;
      const r = isMain
        ? { left: 0, top: 0, right: 1000, bottom: 1000 }
        : { left: 100 + dx, top: 100 + dy, right: 200 + dx, bottom: 200 + dy };
      return { ...r, x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top, toJSON: () => r } as DOMRect;
    });
    render(
      <main>
        <LayoutLockButton />
        <MovableBlock id="center" label="Timer"><p>timer</p></MovableBlock>
      </main>
    );
    expect(screen.queryByRole('button', { name: /move timer/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /unlock layout/i }));
    const handle = screen.getByRole('button', { name: /move timer/i });
    act(() => { fireEvent.keyDown(handle, { key: 'ArrowRight' }); });
    act(() => { fireEvent.keyDown(handle, { key: 'ArrowDown', shiftKey: true }); });
    expect(useLayoutStore.getState().offsets.center).toEqual({ x: 16, y: 64 });
    // Can't leave the main area: the block starts 100px from its left edge.
    for (let i = 0; i < 20; i++) act(() => { fireEvent.keyDown(handle, { key: 'ArrowLeft', shiftKey: true }); });
    expect(useLayoutStore.getState().offsets.center?.x).toBe(-100);
    fireEvent.click(screen.getByRole('button', { name: /^lock layout/i }));
    expect(screen.queryByRole('button', { name: /move timer/i })).toBeNull();
  });

  it('applies a saved offset as a transform on wide screens', () => {
    mockMatchMedia(true);
    useLayoutStore.setState({ offsets: { right: { x: -40, y: 12 } } });
    const { container } = render(<MovableBlock id="right" label="Tasks"><p>tasks</p></MovableBlock>);
    expect((container.querySelector('[data-layout-block="right"]') as HTMLElement).style.transform).toBe('translate(-40px, 12px)');
  });
});
