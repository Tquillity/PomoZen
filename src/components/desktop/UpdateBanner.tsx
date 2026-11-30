import { useEffect } from 'react';

import { useUpdateStore } from '../../store/useUpdateStore';
import { dismissUpdate, installUpdate, startUpdateChecks } from '../../services/updater.service';

export const UpdateBanner = () => {
  const status = useUpdateStore((s) => s.status);
  const version = useUpdateStore((s) => s.version);
  const progress = useUpdateStore((s) => s.progress);
  const error = useUpdateStore((s) => s.error);
  const dismissed = useUpdateStore((s) => s.dismissed);

  useEffect(() => {
    startUpdateChecks();
  }, []);

  const visible =
    (status === 'available' && !dismissed) ||
    status === 'downloading' ||
    status === 'ready' ||
    (status === 'error' && !dismissed);
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-3 app-surface rounded-xl px-4 py-3 text-sm text-white backdrop-blur"
    >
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
  );
};
