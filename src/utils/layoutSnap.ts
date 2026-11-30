/**
 * @fileoverview Snap-to alignment for movable layout blocks. Pure geometry:
 * given the rect a block would have, find a small correction that lines it
 * up with the window centre, other blocks' edges/centres, or equal spacing
 * between its neighbours, plus the guides to draw for that snap.
 *
 * @module layoutSnap
 */

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A full-length alignment line (vertical for axis x, horizontal for axis y). */
export interface LineGuide {
  type: 'line';
  axis: 'x' | 'y';
  pos: number;
}

/** A spacing marker from `a` to `b` along the axis, drawn at cross-axis position `at`. */
export interface GapGuide {
  type: 'gap';
  axis: 'x' | 'y';
  a: number;
  b: number;
  at: number;
}

export type SnapGuide = LineGuide | GapGuide;

export interface SnapResult {
  dx: number;
  dy: number;
  guides: SnapGuide[];
}

export const SNAP_THRESHOLD = 8;

interface AxisCandidate {
  delta: number;
  guides: SnapGuide[];
}

type Axis = 'x' | 'y';

const lo = (r: Rect, axis: Axis) => (axis === 'x' ? r.left : r.top);
const hi = (r: Rect, axis: Axis) => (axis === 'x' ? r.right : r.bottom);
const mid = (r: Rect, axis: Axis) => (lo(r, axis) + hi(r, axis)) / 2;
const cross = (axis: Axis): Axis => (axis === 'x' ? 'y' : 'x');

/** Do two rects overlap on the cross axis (so they are side-by-side neighbours)? */
const overlapsAcross = (a: Rect, b: Rect, axis: Axis) => {
  const c = cross(axis);
  return lo(a, c) < hi(b, c) && lo(b, c) < hi(a, c);
};

const snapAxis = (rect: Rect, area: Rect, others: Rect[], axis: Axis, threshold: number): AxisCandidate | null => {
  const candidates: AxisCandidate[] = [];
  const line = (pos: number): SnapGuide => ({ type: 'line', axis, pos });

  // Window centre.
  const areaMid = mid(area, axis);
  candidates.push({ delta: areaMid - mid(rect, axis), guides: [line(areaMid)] });

  // Other blocks: same edges and centres line up.
  for (const o of others) {
    candidates.push({ delta: lo(o, axis) - lo(rect, axis), guides: [line(lo(o, axis))] });
    candidates.push({ delta: hi(o, axis) - hi(rect, axis), guides: [line(hi(o, axis))] });
    candidates.push({ delta: mid(o, axis) - mid(rect, axis), guides: [line(mid(o, axis))] });
  }

  // Even spacing: equal gaps to the nearest neighbour (or window edge) on each side.
  const size = hi(rect, axis) - lo(rect, axis);
  const neighbours = others.filter((o) => overlapsAcross(o, rect, axis));
  const before = Math.max(lo(area, axis), ...neighbours.filter((o) => hi(o, axis) <= lo(rect, axis) + threshold).map((o) => hi(o, axis)));
  const after = Math.min(hi(area, axis), ...neighbours.filter((o) => lo(o, axis) >= hi(rect, axis) - threshold).map((o) => lo(o, axis)));
  if (after - before > size) {
    const start = (before + after - size) / 2;
    const at = mid(rect, cross(axis));
    candidates.push({
      delta: start - lo(rect, axis),
      guides: [
        { type: 'gap', axis, a: before, b: start, at },
        { type: 'gap', axis, a: start + size, b: after, at },
      ],
    });
  }

  let best: AxisCandidate | null = null;
  for (const c of candidates) {
    if (Math.abs(c.delta) > threshold) continue;
    if (!best || Math.abs(c.delta) < Math.abs(best.delta) - 0.5) {
      best = { delta: c.delta, guides: [...c.guides] };
    } else if (Math.abs(c.delta - best.delta) <= 0.5) {
      // Same snap position from another target: show its guides too.
      best.guides.push(...c.guides);
    }
  }
  return best;
};

/** Snap `rect` (viewport coords) against the area and the other blocks. */
export const computeSnap = (rect: Rect, area: Rect, others: Rect[], threshold = SNAP_THRESHOLD): SnapResult => {
  const x = snapAxis(rect, area, others, 'x', threshold);
  const y = snapAxis(rect, area, others, 'y', threshold);
  const dx = x?.delta ?? 0;
  const dy = y?.delta ?? 0;
  // Gap guides were placed before the other axis moved; shift their cross position.
  const guides = [
    ...(x?.guides ?? []).map((g) => (g.type === 'gap' ? { ...g, at: g.at + dy } : g)),
    ...(y?.guides ?? []).map((g) => (g.type === 'gap' ? { ...g, at: g.at + dx } : g)),
  ];
  return { dx, dy, guides };
};
