import { useEffect, useState } from 'react';

import { detectJustUpdated, fetchReleaseNotes, getAppVersion } from '../../services/releaseNotes.service';
import { ReleaseNotes } from './ReleaseNotes';

type NotesState = { status: 'idle' } | { status: 'loading' } | { status: 'ready'; notes: string } | { status: 'missing' };

/** One-time "Updated to vX" toast on the first launch after an update. */
export const UpdatedToast = () => {
  const [version, setVersion] = useState<string | null>(null);
  const [notes, setNotes] = useState<NotesState>({ status: 'idle' });

  useEffect(() => {
    let cancelled = false;
    void getAppVersion().then((current) => {
      if (cancelled || !current) return;
      setVersion(detectJustUpdated(current));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!version) return null;

  const showNotes = () => {
    if (notes.status !== 'idle') return;
    setNotes({ status: 'loading' });
    void fetchReleaseNotes(version).then((body) =>
      setNotes(body ? { status: 'ready', notes: body } : { status: 'missing' })
    );
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 w-[min(24rem,calc(100%-2rem))] app-surface rounded-xl px-4 py-3 text-sm text-white backdrop-blur"
    >
      <div className="flex items-center gap-3">
        <span className="flex-1 font-semibold">Updated to v{version}</span>
        {notes.status === 'idle' && (
          <button
            type="button"
            onClick={showNotes}
            className="rounded-lg px-2 py-1 underline underline-offset-2 opacity-90 hover:opacity-100 focus-visible:outline focus-visible:outline-2"
          >
            See what&apos;s new
          </button>
        )}
        <button
          type="button"
          onClick={() => setVersion(null)}
          className="rounded-lg px-2 py-1 opacity-80 hover:opacity-100 focus-visible:outline focus-visible:outline-2"
          aria-label="Dismiss update message"
        >
          ✕
        </button>
      </div>
      {notes.status === 'loading' && <p className="mt-2 text-xs text-white/70">Loading release notes…</p>}
      {notes.status === 'missing' && (
        <p className="mt-2 text-xs text-white/70">Release notes are not available right now (are you offline?).</p>
      )}
      {notes.status === 'ready' && <ReleaseNotes notes={notes.notes} />}
    </div>
  );
};
