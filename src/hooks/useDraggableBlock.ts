import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { useLayoutStore } from '../store/useLayoutStore';
import type { LayoutBlockId, LayoutOffset } from '../store/useLayoutStore';
import { computeSnap } from '../utils/layoutSnap';
import type { Rect } from '../utils/layoutSnap';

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
  /** Rects at drag start, for snapping. */
  startRect: Rect | null;
  area: Rect | null;
  others: Rect[];
}

const toRect = (r: DOMRect): Rect => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });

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
  const setGuides = useLayoutStore((s) => s.setGuides);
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
    const el = blockRef.current;
    const area = el?.closest('main');
    // Snap against every other block that isn't nested in (or around) this one.
    const others = el
      ? Array.from(document.querySelectorAll<HTMLElement>('[data-layout-block]'))
          .filter((o) => o !== el && !o.contains(el) && !el.contains(o))
          .map((o) => toRect(o.getBoundingClientRect()))
      : [];
    dragRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      offset: saved,
      ...bounds(saved),
      startRect: el ? toRect(el.getBoundingClientRect()) : null,
      area: area ? toRect(area.getBoundingClientRect()) : null,
      others,
    };
    setLive(saved);
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d) return;
    let x = d.offset.x + e.clientX - d.pointerX;
    let y = d.offset.y + e.clientY - d.pointerY;
    // Hold Alt to move freely without snapping.
    if (!e.altKey && d.startRect && d.area) {
      const mx = x - d.offset.x;
      const my = y - d.offset.y;
      const rect = { left: d.startRect.left + mx, right: d.startRect.right + mx, top: d.startRect.top + my, bottom: d.startRect.bottom + my };
      const snap = computeSnap(rect, d.area, d.others);
      x += snap.dx;
      y += snap.dy;
      setGuides(snap.guides);
    } else {
      setGuides([]);
    }
    setLive({ x: clamp(x, d.minX, d.maxX), y: clamp(y, d.minY, d.maxY) });
  };

  /** The goal card docks under the timer when it is dropped on the timer block. */
  const droppedOnCenter = (x: number, y: number) => {
    const center = document.querySelector('[data-layout-block="center"]');
    if (!center) return false;
    const r = center.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  };

  /** A cancelled pointer (OS gesture, palm rejection) drops the move. */
  const cancelDrag = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setGuides([]);
    setLive(null);
  };

  // A layout saved on a bigger screen can leave a block past the left or top
  // edge of <main>, where scrolling can't reach it. Pull it back in on mount
  // and whenever the window size changes.
  useEffect(() => {
    if (!wide) return;
    const reclamp = () => {
      if (dragRef.current) return;
      const el = blockRef.current;
      const area = el?.closest('main');
      if (!el || !area) return;
      const current = useLayoutStore.getState().offsets[id];
      if (!current) return;
      const r = el.getBoundingClientRect();
      const a = area.getBoundingClientRect();
      const overLeft = a.left - area.scrollLeft - r.left;
      const overTop = a.top - area.scrollTop - r.top;
      if (overLeft <= 0.5 && overTop <= 0.5) return;
      setOffset(id, {
        x: current.x + Math.max(0, overLeft),
        y: current.y + Math.max(0, overTop),
      });
    };
    const frame = window.requestAnimationFrame(reclamp);
    window.addEventListener('resize', reclamp);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', reclamp);
    };
  }, [wide, id, setOffset]);

  const endDrag = (e: PointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setGuides([]);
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
      onPointerCancel: cancelDrag,
      onKeyDown,
    },
  };
};
