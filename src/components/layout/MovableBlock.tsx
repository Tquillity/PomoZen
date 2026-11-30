import type { ReactNode } from 'react';
import clsx from 'clsx';
import { useDraggableBlock } from '../../hooks/useDraggableBlock';
import type { LayoutBlockId } from '../../store/useLayoutStore';

interface MovableBlockProps {
  id: LayoutBlockId;
  label: string;
  className?: string;
  /** Where the drag handle sits: centered above the block, or at its left edge. */
  handle?: 'top' | 'left';
  /** Extra controls shown next to the drag handle while unlocked. */
  actions?: ReactNode;
  /** Hide the whole block (handle included) while its content renders nothing. */
  hideWhenEmpty?: boolean;
  children: ReactNode;
}

/** A layout block that can be dragged on wide screens while the layout is unlocked. */
export const MovableBlock = ({ id, label, className, handle = 'top', actions, hideWhenEmpty = false, children }: MovableBlockProps) => {
  const { blockRef, movable, dragging, style, handleProps } = useDraggableBlock(id);

  return (
    <div
      ref={blockRef}
      data-layout-block={id}
      style={style}
      className={clsx(
        className,
        'relative',
        hideWhenEmpty && '[&:not(:has([data-block-body]>*))]:hidden',
        movable && 'rounded-[32px] outline-2 outline-dashed outline-offset-8 outline-white/35',
        dragging && 'z-40 outline-white/70'
      )}
    >
      {movable && (
        <div
          className={clsx(
            'absolute z-30 flex items-center gap-1.5',
            handle === 'top' ? '-top-4 left-1/2 -translate-x-1/2' : 'left-0 top-1/2 -translate-y-1/2'
          )}
        >
        <button
          type="button"
          {...handleProps}
          aria-label={`Move ${label}. Drag, or use the arrow keys.`}
          title={`Drag to move ${label}. Snaps to alignment; hold Alt to move freely.`}
          className={clsx(
            'flex touch-none whitespace-nowrap items-center gap-1.5 rounded-full border border-white/25 bg-black/45 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white shadow-lg backdrop-blur-md',
            'focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70',
            dragging ? 'cursor-grabbing' : 'cursor-grab'
          )}
        >
          <svg aria-hidden="true" className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="9" cy="6" r="1.6" /><circle cx="15" cy="6" r="1.6" />
            <circle cx="9" cy="12" r="1.6" /><circle cx="15" cy="12" r="1.6" />
            <circle cx="9" cy="18" r="1.6" /><circle cx="15" cy="18" r="1.6" />
          </svg>
          {label}
        </button>
        {actions}
        </div>
      )}
      {hideWhenEmpty ? <div data-block-body className="contents">{children}</div> : children}
    </div>
  );
};
