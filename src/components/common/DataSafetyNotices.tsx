import { useEffect, useState } from 'react';

import { useSessionStore } from '../../store/useSessionStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useTaskStore } from '../../store/useTaskStore';
import { useTimeStore } from '../../store/useTimeStore';
import {
  dismissBackupReminder,
  ensureBackupReminderStarted,
  readBackupReminderState,
  shouldShowBackupReminder,
} from '../../utils/backupReminder';
import { CORRUPT_BACKUP_EVENT, consumeNewCorruptBackups } from '../../utils/persistence';
import { IS_DESKTOP } from '../../utils/platform';

export const CORRUPT_NOTICE_TEXT =
  'Some saved data was damaged and was backed up; the rest was restored.';

const CORRUPT_NOTICE_MS = 15_000;

/** Raw export includes the `.corrupt-*` copies. storage.service loads lazily (Zod). */
const exportRaw = async () => {
  const { exportRawLocalStorage } = await import('../../services/storage.service');
  exportRawLocalStorage();
};

const exportFull = async () => {
  const { exportData } = await import('../../services/storage.service');
  exportData();
};

/**
 * Non-blocking data-safety notices:
 * - once per damaged value: a toast saying a backup copy was kept, with an
 *   "Export it" action;
 * - web only: a monthly "Back up your data" card (browser storage can be
 *   cleared), dismissible and switchable off in Settings.
 */
export const DataSafetyNotices = () => {
  const [corruptVisible, setCorruptVisible] = useState(false);
  const [reminderDismissed, setReminderDismissed] = useState(false);
  // Read once per mount: the reminder is re-evaluated on the next launch.
  const [reminderSnapshot] = useState(() => ({ state: readBackupReminderState(), now: Date.now() }));
  const reminderEnabled = useSettingsStore((state) => state.backupReminderEnabled);
  const toggleBackupReminder = useSettingsStore((state) => state.toggleBackupReminder);
  const hasTasks = useTaskStore((state) => state.tasks.length > 0);
  const hasSessions = useSessionStore((state) => state.sessions.length > 0);
  const hasHistory = useTimeStore((state) => Object.keys(state.history).length > 0);
  const hasData = hasTasks || hasSessions || hasHistory;

  useEffect(() => {
    let timeoutId: number | null = null;
    const show = () => {
      if (consumeNewCorruptBackups().length === 0) return;
      setCorruptVisible(true);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => setCorruptVisible(false), CORRUPT_NOTICE_MS);
    };
    show();
    window.addEventListener(CORRUPT_BACKUP_EVENT, show);
    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      window.removeEventListener(CORRUPT_BACKUP_EVENT, show);
    };
  }, []);

  useEffect(() => {
    if (!IS_DESKTOP) ensureBackupReminderStarted();
  }, []);

  const reminderVisible =
    !IS_DESKTOP &&
    !reminderDismissed &&
    shouldShowBackupReminder(reminderSnapshot.state, {
      enabled: reminderEnabled,
      hasData,
      now: reminderSnapshot.now,
    });

  return (
    <>
      {corruptVisible && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex max-w-[calc(100%-2rem)] items-center gap-3 rounded-2xl bg-(--danger-bg) px-4 py-2.5 text-xs font-medium text-white shadow-2xl"
        >
          <span>{CORRUPT_NOTICE_TEXT}</span>
          <button
            type="button"
            onClick={() => void exportRaw()}
            className="shrink-0 rounded-full bg-white/20 px-3 py-1 font-semibold hover:bg-white/30 transition-colors cursor-pointer"
          >
            Export it
          </button>
          <button
            type="button"
            onClick={() => setCorruptVisible(false)}
            aria-label="Dismiss"
            className="shrink-0 rounded-full px-2 py-1 hover:bg-white/20 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {reminderVisible && (
        <section
          aria-labelledby="backup-reminder-title"
          className="fixed bottom-4 right-4 z-40 w-[min(22rem,calc(100%-2rem))] rounded-2xl border border-white/10 bg-black/60 p-4 text-white shadow-2xl backdrop-blur-md"
        >
          <h2 id="backup-reminder-title" className="text-sm font-semibold">Back up your data</h2>
          <p className="mt-1 text-xs text-white/80">
            Your tasks and history live only in this browser, which can clear them. Save a backup file now and then.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                void exportFull();
                setReminderDismissed(true);
              }}
              className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-(--theme-primary) hover:bg-white/90 transition-colors cursor-pointer"
            >
              Export backup
            </button>
            <button
              type="button"
              onClick={() => {
                dismissBackupReminder();
                setReminderDismissed(true);
              }}
              className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-medium hover:bg-white/25 transition-colors cursor-pointer"
            >
              Not now
            </button>
            <button
              type="button"
              onClick={() => {
                toggleBackupReminder();
                setReminderDismissed(true);
              }}
              className="rounded-full px-3 py-1.5 text-xs font-medium text-white/75 hover:text-white underline-offset-2 hover:underline cursor-pointer"
            >
              Don&rsquo;t remind me
            </button>
          </div>
        </section>
      )}
    </>
  );
};
