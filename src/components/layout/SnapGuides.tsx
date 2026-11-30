import { useLayoutStore } from '../../store/useLayoutStore';

/** Alignment and spacing guides drawn over the window while a block is dragged. */
export const SnapGuides = () => {
  const guides = useLayoutStore((s) => s.guides);
  if (guides.length === 0) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50">
      {guides.map((g, i) => {
        if (g.type === 'line') {
          return g.axis === 'x' ? (
            <div key={i} className="absolute inset-y-0 w-px bg-white/80 shadow-[0_0_6px_var(--snap-glow)]" style={{ left: g.pos }} />
          ) : (
            <div key={i} className="absolute inset-x-0 h-px bg-white/80 shadow-[0_0_6px_var(--snap-glow)]" style={{ top: g.pos }} />
          );
        }
        const length = Math.round(g.b - g.a);
        const style =
          g.axis === 'x'
            ? { left: g.a, top: g.at, width: g.b - g.a }
            : { top: g.a, left: g.at, height: g.b - g.a };
        return (
          <div
            key={i}
            style={style}
            className={
              g.axis === 'x'
                ? 'absolute flex h-px items-center justify-center border-t border-dashed border-white/80'
                : 'absolute flex w-px items-center justify-center border-l border-dashed border-white/80'
            }
          >
            <span className="rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">{length}</span>
          </div>
        );
      })}
    </div>
  );
};
