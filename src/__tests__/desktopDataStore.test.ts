import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({ invoke: invokeMock }));
vi.mock('../services/worker.service', () => ({
  getWorker: vi.fn(() => ({ start: vi.fn(), pause: vi.fn(), reset: vi.fn() })),
  terminateWorker: vi.fn(),
  onWorkerError: vi.fn(),
}));

import {
  DESKTOP_META_KEY,
  WRITE_DEBOUNCE_MS,
  dailyBackupName,
  flushPendingWrites,
  hydrateFromDisk,
  isMirroredKey,
  planReconcile,
  preImportBackupName,
  queueWrite,
  rehydrateStores,
  removeFromDisk,
  startWriteThrough,
  writeDailyBackup,
  type StoredEntry,
} from '../services/desktopDataStore';
import { useTaskStore } from '../store/useTaskStore';
import { createSafeStorage } from '../utils/storageWrapper';

const tasksValue = (title: string) =>
  JSON.stringify({
    state: { tasks: [{ id: 't1', title, completed: false, estPomodoros: 1, actPomodoros: 0 }], activeTaskId: null },
    version: 1,
  });

/** In-memory fake of the Rust data dir. */
let disk: Record<string, StoredEntry> = {};
let backups: Record<string, string> = {};

beforeEach(() => {
  localStorage.clear();
  disk = {};
  backups = {};
  invokeMock.mockReset();
  invokeMock.mockImplementation(async (cmd: string, args: Record<string, unknown> = {}) => {
    switch (cmd) {
      case 'datastore_read_all':
        return { ...disk };
      case 'datastore_write':
        disk[args.key as string] = { value: args.value as string, savedAt: args.savedAt as number };
        return null;
      case 'datastore_remove':
        delete disk[args.key as string];
        return null;
      case 'backup_write': {
        const name = args.name as string;
        if (name in backups && !args.overwrite) return false;
        backups[name] = args.contents as string;
        return true;
      }
      default:
        throw new Error(`unexpected command ${cmd}`);
    }
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('isMirroredKey', () => {
  it('mirrors store keys and the pre-import backup only', () => {
    expect(isMirroredKey('pomo-tasks-storage')).toBe(true);
    expect(isMirroredKey('pomo-intention-storage')).toBe(true);
    expect(isMirroredKey('pomozen-backup-before-import')).toBe(true);
    expect(isMirroredKey('pomo-tasks-storage.corrupt-123')).toBe(false);
    expect(isMirroredKey(DESKTOP_META_KEY)).toBe(false);
    expect(isMirroredKey('pomozen-backup-reminder')).toBe(false);
  });
});

describe('planReconcile', () => {
  const key = 'pomo-tasks-storage';

  it('restores from disk when localStorage is empty or has no write record (wiped profile)', () => {
    expect(planReconcile({}, {}, { [key]: { value: 'disk', savedAt: 5 } }).toLocal).toHaveLength(1);
    // Defaults written by a fresh profile have no meta entry: disk wins.
    expect(planReconcile({ [key]: 'defaults' }, {}, { [key]: { value: 'disk', savedAt: 5 } }).toLocal)
      .toEqual([{ key, value: 'disk', savedAt: 5 }]);
  });

  it('picks the newer side', () => {
    expect(planReconcile({ [key]: 'local' }, { [key]: 4 }, { [key]: { value: 'disk', savedAt: 5 } }).toLocal)
      .toHaveLength(1);
    const localWins = planReconcile({ [key]: 'local' }, { [key]: 6 }, { [key]: { value: 'disk', savedAt: 5 } });
    expect(localWins.toLocal).toHaveLength(0);
    expect(localWins.toDisk).toEqual([key]);
  });

  it('writes local-only keys to disk (first run after upgrading)', () => {
    expect(planReconcile({ [key]: 'local', other: 'x' }, {}, {}).toDisk).toEqual([key]);
  });
});

describe('hydrateFromDisk', () => {
  it('restores a wiped profile and rehydrates the store', async () => {
    disk['pomo-tasks-storage'] = { value: tasksValue('From disk'), savedAt: 1000 };
    const restored = await hydrateFromDisk();
    expect(restored).toEqual(['pomo-tasks-storage']);
    expect(localStorage.getItem('pomo-tasks-storage')).toBe(tasksValue('From disk'));
    expect(JSON.parse(localStorage.getItem(DESKTOP_META_KEY)!)['pomo-tasks-storage']).toBe(1000);

    await rehydrateStores(restored);
    expect(useTaskStore.getState().tasks[0].title).toBe('From disk');
  });

  it('keeps newer local data and pushes it to disk on start', async () => {
    localStorage.setItem('pomo-tasks-storage', tasksValue('Local'));
    localStorage.setItem(DESKTOP_META_KEY, JSON.stringify({ 'pomo-tasks-storage': 2000 }));
    disk['pomo-tasks-storage'] = { value: tasksValue('Old disk'), savedAt: 1000 };

    expect(await hydrateFromDisk()).toEqual([]);
    expect(localStorage.getItem('pomo-tasks-storage')).toBe(tasksValue('Local'));
    const stop = startWriteThrough();
    await flushPendingWrites();
    expect(disk['pomo-tasks-storage']).toEqual({ value: tasksValue('Local'), savedAt: 2000 });
    stop();
  });
});

describe('write-through', () => {
  it('mirrors safe-storage writes to disk after a debounce, coalescing bursts', async () => {
    vi.useFakeTimers();
    const stop = startWriteThrough();
    const storage = createSafeStorage();
    storage.setItem('pomo-tasks-storage', tasksValue('A'));
    storage.setItem('pomo-tasks-storage', tasksValue('B'));
    storage.setItem('unrelated', 'x');
    expect(invokeMock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(WRITE_DEBOUNCE_MS + 10);
    const writes = invokeMock.mock.calls.filter(([cmd]) => cmd === 'datastore_write');
    expect(writes).toHaveLength(1);
    expect(disk['pomo-tasks-storage'].value).toBe(tasksValue('B'));
    expect(disk.unrelated).toBeUndefined();
    // The write time is recorded in localStorage for the next start.
    expect(JSON.parse(localStorage.getItem(DESKTOP_META_KEY)!)['pomo-tasks-storage'])
      .toBe(disk['pomo-tasks-storage'].savedAt);

    storage.removeItem('pomo-tasks-storage');
    await vi.advanceTimersByTimeAsync(WRITE_DEBOUNCE_MS + 10);
    expect(disk['pomo-tasks-storage']).toBeUndefined();
    stop();
  });

  it('reports a failed disk write once without throwing', async () => {
    const listener = vi.fn();
    window.addEventListener('storage-error', listener);
    invokeMock.mockRejectedValue(new Error('disk full'));
    queueWrite('pomo-tags-storage', '{}');
    await flushPendingWrites();
    queueWrite('pomo-tags-storage', '{"a":1}');
    await flushPendingWrites();
    expect(listener.mock.calls.length).toBeLessThanOrEqual(1);
    window.removeEventListener('storage-error', listener);
  });

  it('removes disk copies on factory reset', async () => {
    disk['pomo-time-storage'] = { value: '{}', savedAt: 1 };
    await removeFromDisk(['pomo-time-storage']);
    expect(disk['pomo-time-storage']).toBeUndefined();
  });
});

describe('daily backups', () => {
  it('writes one full backup (export format v4) per day', async () => {
    const now = new Date(2026, 10, 30, 12).getTime();
    expect(await writeDailyBackup(now)).toBe(true);
    expect(await writeDailyBackup(now + 3600_000)).toBe(false);
    const backup = JSON.parse(backups[dailyBackupName('2026-11-30')]);
    expect(backup.version).toBe(4);
    expect(backup.taskStore).toBeDefined();
    expect(backup.intentionStore).toBeDefined();
    expect(preImportBackupName(123.4)).toBe('pomozen-pre-import-123.json');
  });
});
