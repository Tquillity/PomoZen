import { describe, expect, it } from 'vitest';
import { computeSnap } from '../utils/layoutSnap';

const area = { left: 0, top: 0, right: 1000, bottom: 800 };
const box = (left: number, top: number, w = 100, h = 100) => ({ left, top, right: left + w, bottom: top + h });

describe('computeSnap', () => {
  it('snaps to the window centre within the threshold', () => {
    // centre x = 455 → window centre 500 is 45 away (no snap); 494 → snaps by 6.
    expect(computeSnap(box(405, 10), area, []).dx).toBe(0);
    const r = computeSnap(box(444, 10), area, []);
    expect(r.dx).toBe(6);
    expect(r.guides).toContainEqual({ type: 'line', axis: 'x', pos: 500 });
  });

  it('aligns top edges with another block', () => {
    const other = box(700, 200, 200, 300);
    const r = computeSnap(box(100, 205), area, [other]);
    expect(r.dy).toBe(-5);
    expect(r.guides).toContainEqual({ type: 'line', axis: 'y', pos: 200 });
  });

  it('aligns centres with another block', () => {
    const other = box(100, 500, 300, 100); // centre x 250
    const r = computeSnap(box(196, 100), area, [other]); // centre x 246
    expect(r.dx).toBe(4);
  });

  it('centres between neighbours with equal gaps', () => {
    const leftBlock = box(0, 300, 200, 100); // right edge 200
    const rightBlock = box(800, 300, 200, 100); // left edge 800
    // 100 wide block; equal gaps put its left at 450. Start at 443 → snaps +7 (window centre agrees).
    const r = computeSnap(box(443, 320), area, [leftBlock, rightBlock]);
    expect(r.dx).toBe(7);
    const gaps = r.guides.filter((g) => g.type === 'gap');
    expect(gaps).toHaveLength(2);
    expect(gaps.map((g) => g.type === 'gap' && g.b - g.a)).toEqual([250, 250]);
  });

  it('does nothing when nothing is close', () => {
    expect(computeSnap(box(123, 77), area, [box(700, 500)])).toEqual({ dx: 0, dy: 0, guides: [] });
  });
});
