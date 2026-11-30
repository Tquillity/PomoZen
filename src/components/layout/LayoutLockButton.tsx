import { useWideLayout } from '../../hooks/useDraggableBlock';
import { useLayoutStore } from '../../store/useLayoutStore';

/** Header toggle that freezes or unfreezes the movable layout (wide screens only). */
export const LayoutLockButton = () => {
  const wide = useWideLayout();
  const locked = useLayoutStore((s) => s.locked);
  const toggleLocked = useLayoutStore((s) => s.toggleLocked);
  const resetLayout = useLayoutStore((s) => s.resetLayout);
  const hasOffsets = useLayoutStore((s) => Object.keys(s.offsets).length > 0);

  if (!wide) return null;

  return (
    <>
      {!locked && hasOffsets && (
        <button
          type="button"
          onClick={resetLayout}
          className="bg-white/20 hover:bg-white/30 text-white text-xs sm:text-sm font-medium px-3 sm:px-4 py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap"
        >
          Reset layout
        </button>
      )}
      <button
        type="button"
        onClick={toggleLocked}
        aria-pressed={!locked}
        aria-label={locked ? 'Unlock layout to move blocks' : 'Lock layout'}
        title={locked ? 'Unlock layout to move blocks' : 'Lock layout'}
        className={
          locked
            ? 'bg-white/20 p-2 rounded-full hover:bg-white/30 text-white transition-colors cursor-pointer flex items-center justify-center'
            : 'bg-white p-2 rounded-full text-(--theme-bg) transition-colors cursor-pointer flex items-center justify-center shadow-lg'
        }
      >
        {locked ? (
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
          </svg>
        ) : (
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 10.5V6.75a4.5 4.5 0 1 1 9 0v3.75M3.75 21.75h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H3.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
          </svg>
        )}
      </button>
    </>
  );
};
