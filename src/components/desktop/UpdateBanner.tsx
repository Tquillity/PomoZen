import { useEffect } from 'react';

import { useUpdateStore } from '../../store/useUpdateStore';
import { dismissUpdate, installUpdate, startUpdateChecks } from '../../services/updater.service';
import { ReleaseNotes } from './ReleaseNotes';
import { UpdatedToast } from './UpdatedToast';

export const UpdateBanner = () => {
  const status = useUpdateStore((s) => s.status);
  const version = useUpdateStore((s) => s.version);
  const progress = useUpdateStore((s) => s.progress);
  const error = useUpdateStore((s) => s.error);
  const dismissed = useUpdateStore((s) => s.dismissed);
  const notes = useUpdateStore((s) => s.notes);

  useEffect(() => {
    startUpdateChecks();
  }, []);

  const visible =
    (status === 'available' && !dismissed) ||
    status === 'downloading' ||
    status === 'ready' ||
    (status === 'error' && !dismissed);
  return (
    <>
    <UpdatedToast />
    {visible && (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100%-2rem)] -translate-x-1/2 flex-col app-surface rounded-xl px-4 py-3 text-sm text-white backdrop-blur"
    >
      <div className="flex flex-wrap items-center gap-3">
      {status === 'available' && (
        <>
          <span>PomoZen {version} is available.</span>
          <button
            type="button"
            onClick={() => void installUpdate()}
            className="rounded-lg bg-white px-3 py-1 font-semibold text-[var(--theme-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Install and restart
          </button>
          <button
            type="button"
            onClick={dismissUpdate}
            className="rounded-lg px-2 py-1 opacity-80 hover:opacity-100 focus-visible:outline focus-visible:outline-2"
          >
            Later
          </button>
        </>
      )}
      {status === 'downloading' && <span>Downloading update… {progress}%</span>}
      {status === 'ready' && <span>Update installed. Restarting…</span>}
      {status === 'error' && (
        <>
          <span>Update failed: {error}</span>
          <button
            type="button"
            onClick={dismissUpdate}
            className="rounded-lg px-2 py-1 opacity-80 hover:opacity-100 focus-visible:outline focus-visible:outline-2"
          >
            Dismiss
          </button>
        </>
      )}
      </div>
      {status === 'available' && notes && notes.trim() !== '' && (
        <details className="mt-2 max-w-[32rem] group">
          <summary className="cursor-pointer select-none text-xs font-semibold opacity-90 hover:opacity-100 focus-visible:outline focus-visible:outline-2">
            What&apos;s new in v{version?.replace(/^v/, '')}
          </summary>
          <ReleaseNotes notes={notes} />
        </details>
      )}
    </div>
    )}
    </>
  );
};
