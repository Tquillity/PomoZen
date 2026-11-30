import { useUpdateStore } from '../../store/useUpdateStore';
import { checkForUpdates, installUpdate } from '../../services/updater.service';

interface UpdateSettingsProps {
  version: string;
}

/** App version and a manual "Check for updates" with its result (desktop only). */
export const UpdateSettings = ({ version }: UpdateSettingsProps) => {
  const status = useUpdateStore((s) => s.status);
  const latest = useUpdateStore((s) => s.version);
  const lastOutcome = useUpdateStore((s) => s.lastOutcome);
  const progress = useUpdateStore((s) => s.progress);

  let message: string;
  if (status === 'checking') message = 'Checking for updates…';
  else if (status === 'downloading') message = `Downloading update… ${progress}%`;
  else if (status === 'ready') message = 'Update installed. Restarting…';
  else if (status === 'available' || lastOutcome === 'available') message = `Version ${latest ?? ''} is available.`;
  else if (status === 'error') message = 'The update could not be installed.';
  else if (lastOutcome === 'up-to-date') message = "You're up to date.";
  else if (lastOutcome === 'error') message = "Couldn't check for updates. Are you offline?";
  else message = '';

  const canInstall = status === 'available';
  const busy = status === 'checking' || status === 'downloading' || status === 'ready';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-black/20 px-3 py-2.5">
      <div className="flex flex-col">
        <span className="font-medium text-white">PomoZen v{version}</span>
        <span className="text-xs text-white/60" role="status" aria-live="polite">
          {message}
        </span>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => void (canInstall ? installUpdate() : checkForUpdates())}
        className="rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {canInstall ? 'Install and restart' : 'Check for updates'}
      </button>
    </div>
  );
};
