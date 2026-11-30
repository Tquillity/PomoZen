/**
 * @fileoverview Web only: when to show the gentle monthly "Back up your data"
 * reminder. Browser storage can be cleared by the browser or the user, so an
 * exported file is the only copy that survives that.
 *
 * Timestamps are device-local (not part of backups) and live under
 * BACKUP_REMINDER_KEY.
 *
 * @module backupReminder
 */

import { createSafeStorage } from './storageWrapper';

export const BACKUP_REMINDER_KEY = 'pomozen-backup-reminder';
export const BACKUP_REMINDER_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;

export interface BackupReminderState {
  /** First time the reminder logic ran on this device. */
  firstSeenAt?: number;
  /** Last full export. */
  lastBackupAt?: number;
  /** Last "Not now". */
  dismissedAt?: number;
}

const isTimestamp = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

export const readBackupReminderState = (): BackupReminderState => {
  try {
    const raw = createSafeStorage().getItem(BACKUP_REMINDER_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return {};
    const record = parsed as Record<string, unknown>;
    const state: BackupReminderState = {};
    if (isTimestamp(record.firstSeenAt)) state.firstSeenAt = record.firstSeenAt;
    if (isTimestamp(record.lastBackupAt)) state.lastBackupAt = record.lastBackupAt;
    if (isTimestamp(record.dismissedAt)) state.dismissedAt = record.dismissedAt;
    return state;
  } catch {
    return {};
  }
};

const writeState = (patch: BackupReminderState) => {
  createSafeStorage().setItem(
    BACKUP_REMINDER_KEY,
    JSON.stringify({ ...readBackupReminderState(), ...patch })
  );
};

/** Record a full export (resets the reminder clock). */
export const markBackupTaken = (now: number = Date.now()) => writeState({ lastBackupAt: now });

/** "Not now": ask again in a month. */
export const dismissBackupReminder = (now: number = Date.now()) => writeState({ dismissedAt: now });

/** Start the clock on first use so new users are not reminded right away. */
export const ensureBackupReminderStarted = (now: number = Date.now()) => {
  if (readBackupReminderState().firstSeenAt === undefined) {
    writeState({ firstSeenAt: now });
  }
};

/**
 * Pure rule: remind once a month since the last export, dismissal or first
 * use, but only when there is something worth backing up.
 */
export const shouldShowBackupReminder = (
  state: BackupReminderState,
  options: { enabled: boolean; hasData: boolean; now: number }
): boolean => {
  if (!options.enabled || !options.hasData) return false;
  const last = Math.max(state.firstSeenAt ?? options.now, state.lastBackupAt ?? 0, state.dismissedAt ?? 0);
  return options.now - last >= BACKUP_REMINDER_INTERVAL_MS;
};
