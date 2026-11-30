import { useRef, useState } from 'react';

/**
 * "Your data": full export/import of everything PomoZen stores (tasks, stats,
 * settings, history), plus the app version. Replaces the old footer bar.
 */
export const DataSettings = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');

  // storage.service pulls in Zod; load it only when the user imports/exports.
  const handleExport = async () => {
    const { exportData } = await import('../../services/storage.service');
    exportData();
    setStatus('Export started. Check your downloads.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const { importData } = await import('../../services/storage.service');
    const success = await importData(file);
    // importData reports errors itself and returns false on cancel too.
    if (success) setStatus('Data imported.');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="app-modal-section app-subsurface rounded-[24px] p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="app-modal-section-title">Your data</h3>
        <span className="text-xs text-white/70" data-testid="app-version">PomoZen v{__APP_VERSION__}</span>
      </div>
      <p className="mb-3 text-xs text-white/70">
        Everything stays on this device. Export saves your tasks, stats, history and settings to one file.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={handleExport}
          className="flex-1 rounded-xl bg-white/10 py-2.5 text-xs text-white transition-colors hover:bg-white/20"
        >
          Export all data
        </button>
        <label className="flex-1 cursor-pointer rounded-xl bg-white/10 py-2.5 text-center text-xs text-white transition-colors hover:bg-white/20 focus-within:ring-2 focus-within:ring-white/50">
          Import data
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImport}
            className="sr-only"
            aria-label="Import data from a PomoZen export file"
          />
        </label>
      </div>
      <p className="mt-2 text-xs text-white/70" aria-live="polite">{status}</p>
    </div>
  );
};
