import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { useLayoutStore } from '../store/useLayoutStore';
import type { LayoutBlockId, LayoutOffset } from '../store/useLayoutStore';

/** Blocks are movable only in the wide (Tailwind `xl`) layout. */
export const WIDE_LAYOUT_QUERY = '(min-width: 1280px)';
const KEY_STEP = 16;
const KEY_STEP_LARGE = 64;
const ZERO: LayoutOffset = { x: 0, y: 0 };

const matchesWide = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(WIDE_LAYOUT_QUERY).matches;

export const useWideLayout = (): boolean => {
  const [wide, setWide] = useState(matchesWide);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(WIDE_LAYOUT_QUERY);
    const onChange = () => setWide(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return wide;
};

interface DragStart {
  pointerX: number;
  pointerY: number;
  offset: LayoutOffset;
  /** Allowed movement range so the block stays inside the window area. */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/**
 * Drag + keyboard movement for one layout block. The offset is a CSS
 * translate from the block's grid position, kept inside the `<main>` area.
 */
export const useDraggableBlock = (id: LayoutBlockId) => {
  const wide = useWideLayout();
  const locked = useLayoutStore((s) => s.locked);
  const saved = useLayoutStore((s) => s.offsets[id]) ?? ZERO;
  const setOffset = useLayoutStore((s) => s.setOffset);
  const goalDocked = useLayoutStore((s) => s.goalDocked);
  const setGoalDocked = useLayoutStore((s) => s.setGoalDocked);
  const blockRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragStart | null>(null);
  const [live, setLive] = useState<LayoutOffset | null>(null);

  const movable = wide && !locked;
  const offset = wide ? (live ?? saved) : ZERO;

  const bounds = (from: LayoutOffset) => {
    const el = blockRef.current;
    const area = el?.closest('main');
    if (!el || !area) return { minX: -Infinity, maxX: Infinity, minY: -Infinity, maxY: Infinity };
    const r = el.getBoundingClientRect();
    const a = area.getBoundingClientRect();
    // Range for the offset (not the delta), so it works from any start point.
    const minX = from.x + (a.left - r.left);
    const maxX = from.x + (a.right - r.right);
    const minY = from.y + (a.top - r.top);
    const maxY = from.y + (a.bottom - r.bottom);
    return {
      minX: Math.min(minX, from.x),
      maxX: Math.max(maxX, from.x),
      minY: Math.min(minY, from.y),
      maxY: Math.max(maxY, from.y),
    };
  };

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (!movable || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { pointerX: e.clientX, pointerY: e.clientY, offset: saved, ...bounds(saved) };
    setLive(saved);
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d) return;
    setLive({
      x: clamp(d.offset.x + e.clientX - d.pointerX, d.minX, d.maxX),
      y: clamp(d.offset.y + e.clientY - d.pointerY, d.minY, d.maxY),
    });
  };

  /** The goal card docks under the timer when it is dropped on the timer block. */
  const droppedOnCenter = (x: number, y: number) => {
    const center = document.querySelector('[data-layout-block="center"]');
    if (!center) return false;
    const r = center.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  const endDrag = (e: PointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (id === 'left' && !goalDocked && droppedOnCenter(e.clientX, e.clientY)) {
      setGoalDocked(true);
    } else if (live) {
      setOffset(id, live);
    }
    setLive(null);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (!movable) return;
    const step = e.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
    const delta: Record<string, LayoutOffset> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const move = delta[e.key];
    if (!move) return;
    e.preventDefault();
    const b = bounds(saved);
    setOffset(id, {
      x: clamp(saved.x + move.x, b.minX, b.maxX),
      y: clamp(saved.y + move.y, b.minY, b.maxY),
    });
  };

  return {
    blockRef,
    movable,
    dragging: live !== null,
    style: offset.x || offset.y ? { transform: `translate(${offset.x}px, ${offset.y}px)` } : undefined,
    handleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onKeyDown,
    },
  };
};
