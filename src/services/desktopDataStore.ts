/**
 * @fileoverview Desktop app only: durable copies of the persisted stores.
 *
 * `localStorage` stays the fast, synchronous cache that Zustand `persist`
 * reads and writes. Every write to a persisted store key is mirrored
 * (debounced) to `<app data dir>/data/<key>.json` by Rust, with atomic
 * writes. On startup, before React mounts, `hydrateFromDisk` restores
 * `localStorage` from disk when the disk copy is newer or the WebView profile
 * was wiped, so a changed identifier or an uninstaller that deletes the
 * WebView data loses nothing.
 *
 * Which copy wins: `localStorage` keeps the time of each mirrored write in
 * DESKTOP_META_KEY. The disk copy wins when it is newer, or when
 * `localStorage` has no record for the key (fresh or wiped profile: the
 * stores have only written defaults). Otherwise `localStorage` wins and is
 * written to disk.
 *
 * Also takes the daily rotating backups (Rust prunes them to 14 daily +
 * 8 weekly) and lists / reads backups for "Restore from backup".
 *
 * Only imported dynamically behind `import.meta.env.MODE === 'desktop'`, so
 * the web bundle never contains it.
 *
 * @module desktopDataStore
 */

import { invoke } from '@tauri-apps/api/core';

import { IMPORT_BACKUP_KEY, createBackupSnapshot } from './storage.service';
import { useIntentionStore } from '../store/useIntentionStore';
import { useLayoutStore } from '../store/useLayoutStore';
import { useSessionStore } from '../store/useSessionStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useTagStore } from '../store/useTagStore';
import { useTaskStore } from '../store/useTaskStore';
import { useTimeStore } from '../store/useTimeStore';
import { setStorageWriteObserver } from '../utils/storageWrapper';
import { getDayKey } from '../utils/taskPlanner';

/** localStorage key with `{ [key]: savedAt }` of the last mirrored writes. */
export const DESKTOP_META_KEY = 'pomozen-desktop-sync-meta';
export const WRITE_DEBOUNCE_MS = 500;
const DAILY_BACKUP_CHECK_MS = 60 * 60 * 1000;
const FIRST_BACKUP_DELAY_MS = 10_000;

export interface StoredEntry {
  savedAt: number;
  value: string;
}

export interface BackupInfo {
  name: string;
  size: number;
  modifiedMs: number;
}

const PERSISTED_STORES = {
  'pomo-time-storage': useTimeStore,
  'pomo-tasks-storage': useTaskStore,
  'pomo-settings-storage': useSettingsStore,
  'pomo-sessions-storage': useSessionStore,
  'pomo-tags-storage': useTagStore,
  'pomo-intention-storage': useIntentionStore,
  'pomo-layout-storage': useLayoutStore,
} as const;

/** Persisted store keys (`pomo-*-storage`) and the pre-import backup. */
export const isMirroredKey = (key: string): boolean =>
  /^pomo-[a-z0-9-]+-storage$/.test(key) || key === IMPORT_BACKUP_KEY;

export const dailyBackupName = (day: string) => `pomozen-daily-${day}.json`;
export const preImportBackupName = (now: number) => `pomozen-pre-import-${Math.floor(now)}.json`;

const readMeta = (): Record<string, number> => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(DESKTOP_META_KEY) ?? '{}');
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const meta: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'number' && Number.isFinite(value)) meta[key] = value;
    }
    return meta;
  } catch {
    return {};
  }
};

const writeMeta = (meta: Record<string, number>) => {
  try {
    localStorage.setItem(DESKTOP_META_KEY, JSON.stringify(meta));
  } catch {
    // Quota: the disk copy is still written; the next write retries.
  }
};

const readLocal = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const localMirroredKeys = (): string[] => {
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && isMirroredKey(key)) keys.push(key);
    }
  } catch {
    // Storage unavailable.
  }
  return keys;
};

export interface ReconcilePlan {
  /** Disk copies to restore into localStorage. */
  toLocal: Array<{ key: string } & StoredEntry>;
  /** localStorage keys to write to disk. */
  toDisk: string[];
}

/** Pure: decide which side wins for every key (see the module comment). */
export const planReconcile = (
  local: Record<string, string>,
  meta: Record<string, number>,
  disk: Record<string, StoredEntry>
): ReconcilePlan => {
  const plan: ReconcilePlan = { toLocal: [], toDisk: [] };
  for (const [key, entry] of Object.entries(disk)) {
    if (!isMirroredKey(key)) continue;
    const localValue = local[key];
    const localAt = meta[key];
    if (localValue === undefined || localAt === undefined || entry.savedAt > localAt) {
      if (localValue !== entry.value || localAt !== entry.savedAt) {
        plan.toLocal.push({ key, ...entry });
      }
    } else if (localAt > entry.savedAt && localValue !== entry.value) {
      plan.toDisk.push(key);
    }
  }
  for (const key of Object.keys(local)) {
    if (isMirroredKey(key) && !(key in disk)) plan.toDisk.push(key);
  }
  return plan;
};

const pending = new Map<string, { value: string | null; savedAt: number }>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let writeFailureReported = false;

const reportWriteFailure = () => {
  if (writeFailureReported) return;
  writeFailureReported = true;
  window.dispatchEvent(
    new CustomEvent('storage-error', {
      detail: { message: 'Could not save a copy of your data to disk. It is still kept in the app.' },
    })
  );
};

/** Write every pending change to disk now. */
export const flushPendingWrites = async (): Promise<void> => {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  const batch = [...pending.entries()];
  pending.clear();
  await Promise.all(
    batch.map(async ([key, { value, savedAt }]) => {
      try {
        if (value === null) {
          await invoke('datastore_remove', { key });
        } else {
          await invoke('datastore_write', { key, value, savedAt });
        }
      } catch {
        reportWriteFailure();
      }
    })
  );
};

/** Queue a mirrored key for the next (debounced) disk write. */
export const queueWrite = (key: string, value: string | null, savedAt: number = Date.now()) => {
  if (!isMirroredKey(key)) return;
  const meta = readMeta();
  if (value === null) {
    delete meta[key];
  } else {
    meta[key] = savedAt;
  }
  writeMeta(meta);
  pending.set(key, { value, savedAt });
  if (flushTimer !== null) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushPendingWrites();
  }, WRITE_DEBOUNCE_MS);
};

/**
 * Restore localStorage from disk where the disk copy wins, and queue the
 * keys where localStorage wins. Returns the keys that were restored.
 */
export const hydrateFromDisk = async (): Promise<string[]> => {
  const disk = await invoke<Record<string, StoredEntry>>('datastore_read_all');
  const local: Record<string, string> = {};
  for (const key of localMirroredKeys()) {
    const value = readLocal(key);
    if (value !== null) local[key] = value;
  }
  const meta = readMeta();
  const plan = planReconcile(local, meta, disk);

  const restored: string[] = [];
  for (const { key, value, savedAt } of plan.toLocal) {
    try {
      if (local[key] !== value) {
        localStorage.setItem(key, value);
        restored.push(key);
      }
      meta[key] = savedAt;
    } catch {
      // Quota: keep what is there.
    }
  }
  writeMeta(meta);

  for (const key of plan.toDisk) {
    const value = readLocal(key);
    if (value !== null) {
      pending.set(key, { value, savedAt: meta[key] ?? Date.now() });
      if (meta[key] === undefined) {
        meta[key] = pending.get(key)!.savedAt;
      }
    }
  }
  writeMeta(meta);
  return restored;
};

/** Re-read the stores whose localStorage value was replaced from disk. */
export const rehydrateStores = async (keys: readonly string[]): Promise<void> => {
  for (const key of keys) {
    const store = PERSISTED_STORES[key as keyof typeof PERSISTED_STORES];
    if (store) await store.persist.rehydrate();
  }
};

/**
 * Mirror every later write (from this window, and from other windows such as
 * the mini timer via the `storage` event) to disk. Returns a stop function.
 */
export const startWriteThrough = (): (() => void) => {
  setStorageWriteObserver((key, value) => queueWrite(key, value));
  const onStorage = (event: StorageEvent) => {
    if (event.key && isMirroredKey(event.key)) queueWrite(event.key, event.newValue);
  };
  const onHide = () => {
    if (document.visibilityState === 'hidden') void flushPendingWrites();
  };
  const onPageHide = () => void flushPendingWrites();
  window.addEventListener('storage', onStorage);
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', onPageHide);
  if (pending.size > 0) void flushPendingWrites();
  return () => {
    setStorageWriteObserver(null);
    window.removeEventListener('storage', onStorage);
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', onPageHide);
  };
};

/** Remove keys from localStorage and disk (factory reset from the error screen). */
export const removeFromDisk = async (keys: readonly string[]): Promise<void> => {
  const meta = readMeta();
  keys.forEach((key) => delete meta[key]);
  writeMeta(meta);
  await Promise.all(keys.map((key) => invoke('datastore_remove', { key }).catch(() => undefined)));
};

export const writeBackupFile = (name: string, contents: string, overwrite: boolean) =>
  invoke<boolean>('backup_write', { name, contents, overwrite });

/** Write today's backup unless it already exists. Returns whether one was written. */
export const writeDailyBackup = async (now: number = Date.now()): Promise<boolean> => {
  try {
    return await writeBackupFile(
      dailyBackupName(getDayKey(now)),
      JSON.stringify(createBackupSnapshot(), null, 2),
      false
    );
  } catch {
    return false;
  }
};

let backupTimer: ReturnType<typeof setInterval> | null = null;

/** Daily backup shortly after launch, then checked every hour (for apps left open overnight). */
export const scheduleDailyBackups = () => {
  if (backupTimer !== null) return;
  setTimeout(() => void writeDailyBackup(), FIRST_BACKUP_DELAY_MS);
  backupTimer = setInterval(() => void writeDailyBackup(), DAILY_BACKUP_CHECK_MS);
};

export const listBackups = () => invoke<BackupInfo[]>('backup_list');
export const readBackup = (name: string) => invoke<string>('backup_read', { name });
export const openBackupsFolder = () => invoke('open_backups_folder');

/**
 * Startup, before React mounts: restore from disk, then start mirroring and
 * the daily backups. Never throws; the app starts from localStorage if the
 * disk layer fails.
 */
export const bootDesktopData = async (): Promise<void> => {
  try {
    const restored = await hydrateFromDisk();
    await rehydrateStores(restored);
  } catch {
    // Disk unavailable: run from localStorage only.
  }
  startWriteThrough();
  scheduleDailyBackups();
};
