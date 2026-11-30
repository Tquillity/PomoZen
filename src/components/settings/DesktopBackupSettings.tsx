import { useEffect, useState } from 'react';

import {
  listBackups,
  openBackupsFolder,
  readBackup,
  type BackupInfo,
} from '../../services/desktopDataStore';
import { importBackupText } from '../../services/storage.service';

/** `pomozen-daily-2026-11-30.json` → readable label. */
const describeBackup = (backup: BackupInfo): string => {
  const daily = /^pomozen-daily-(\d{4}-\d{2}-\d{2})\.json$/.exec(backup.name);
  if (daily) return `Daily backup, ${daily[1]}`;
  const when = backup.modifiedMs > 0 ? new Date(backup.modifiedMs).toLocaleString() : backup.name;
  return `Before import, ${when}`;
};

/**
 * Desktop app only: automatic backups (daily, 14 daily + 8 weekly kept).
 * "Restore from backup…" reuses the import: it asks for confirmation and
 * saves the current data first.
 */
export const DesktopBackupSettings = () => {
  const [backups, setBackups] = useState<BackupInfo[] | null>(null);
  const [selected, setSelected] = useState('');
  const [status, setStatus] = useState('');

  const refresh = () =>
    listBackups()
      .then((list) => {
        setBackups(list);
        setSelected((current) => current || list[0]?.name || '');
      })
      .catch(() => setBackups([]));

  useEffect(() => {
    void refresh();
  }, []);

  const handleOpenFolder = () => {
    openBackupsFolder().catch(() => setStatus('Could not open the backups folder.'));
  };

  const handleRestore = async () => {
    if (!selected) return;
    setStatus('');
    try {
      const restored = await importBackupText(await readBackup(selected));
      if (restored) {
        setStatus('Backup restored.');
        void refresh();
      }
    } catch {
      setStatus('Could not read that backup.');
    }
  };

  return (
    <div className="app-modal-section app-subsurface rounded-[24px] p-4 sm:p-5">
      <h3 className="app-modal-section-title">Backups</h3>
      <p className="text-xs text-white/75">
        PomoZen saves a full backup every day and keeps the last 14 days plus 8 weekly copies.
        Your data is also kept on disk, so it survives reinstalls.
      </p>

      <button
        type="button"
        onClick={handleOpenFolder}
        className="w-full bg-white/10 hover:bg-white/20 text-white text-xs py-2.5 rounded-xl transition-colors cursor-pointer"
      >
        Open backups folder
      </button>

      {backups && backups.length > 0 ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="restore-backup-select" className="sr-only">Backup to restore</label>
          <select
            id="restore-backup-select"
            name="restore-backup"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="flex-1 border border-white/20 bg-black/20 text-white text-xs rounded-xl px-3 py-2 focus:ring-2 focus:ring-white/50 focus:outline-none"
          >
            {backups.map((backup) => (
              <option key={backup.name} value={backup.name} className="bg-(--surface-menu) text-white">
                {describeBackup(backup)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleRestore()}
            disabled={!selected}
            className="bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white text-xs px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
          >
            Restore from backup…
          </button>
        </div>
      ) : (
        <p className="text-xs text-white/60">
          {backups === null ? 'Loading backups…' : 'The first backup is saved a few seconds after launch.'}
        </p>
      )}

      {status && (
        <p role="status" className="text-xs text-white/85">{status}</p>
      )}
    </div>
  );
};
