/**
 * @fileoverview Helpers that keep persisted store data safe.
 *
 * - `createValidatedJSONStorage`: a Zustand `PersistStorage` that keeps a copy
 *   of unreadable (corrupt JSON) values before the store falls back to
 *   defaults, and skips writes that would not change what is stored.
 * - `validatePersisted`: validates hydrated state with a Zod schema. When the
 *   data is invalid it keeps a copy of the raw value and salvages every field
 *   (and every array item / record entry) that is still valid.
 *
 * @module persistence
 */

import { z } from 'zod';
import type { PersistStorage, StorageValue } from 'zustand/middleware';
import { createSafeStorage } from './storageWrapper';

let sharedStorage: Storage | null = null;

const getStorage = (): Storage => {
  if (!sharedStorage) {
    sharedStorage = createSafeStorage();
  }
  return sharedStorage;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const getCorruptBackupKey = (key: string, now: number = Date.now()) =>
  `${key}.corrupt-${now}`;

/** Corrupt-value copies kept per store key; older ones are deleted. */
export const MAX_CORRUPT_BACKUPS_PER_KEY = 3;

/** Fired (on window) whenever a corrupt-value copy is made. */
export const CORRUPT_BACKUP_EVENT = 'pomozen:corrupt-backup';

const CORRUPT_MARKER = '.corrupt-';

/** Corrupt-value copies created since the app started and not yet shown. */
let unseenCorruptBackups: string[] = [];
let lastCorruptStamp = 0;

/** Take (and forget) the corrupt-value copies created since the last call. */
export const consumeNewCorruptBackups = (): string[] => {
  const taken = unseenCorruptBackups;
  unseenCorruptBackups = [];
  return taken;
};

const corruptStamp = (key: string): number => {
  const stamp = Number(key.slice(key.lastIndexOf(CORRUPT_MARKER) + CORRUPT_MARKER.length));
  return Number.isFinite(stamp) ? stamp : 0;
};

/**
 * Keep at most `max` corrupt-value copies per store key (the newest ones).
 * With `key`, only that key's copies are pruned.
 */
export const pruneCorruptBackups = (
  key?: string,
  max: number = MAX_CORRUPT_BACKUPS_PER_KEY
): string[] => {
  const storage = getStorage();
  const byKey = new Map<string, string[]>();
  for (let i = 0; i < storage.length; i += 1) {
    const name = storage.key(i);
    if (!name) continue;
    const at = name.lastIndexOf(CORRUPT_MARKER);
    if (at <= 0) continue;
    const base = name.slice(0, at);
    if (key !== undefined && base !== key) continue;
    byKey.set(base, [...(byKey.get(base) ?? []), name]);
  }

  const removed: string[] = [];
  for (const names of byKey.values()) {
    names
      .sort((a, b) => corruptStamp(b) - corruptStamp(a))
      .slice(max)
      .forEach((name) => {
        storage.removeItem(name);
        removed.push(name);
      });
  }
  return removed;
};

/**
 * Copy a raw stored value to `<key>.corrupt-<timestamp>` so that it is not
 * lost when the store overwrites it with defaults. Only the newest
 * MAX_CORRUPT_BACKUPS_PER_KEY copies per key are kept.
 */
export const backupCorruptValue = (key: string, raw?: string | null): string | null => {
  const storage = getStorage();
  const value = raw ?? storage.getItem(key);
  if (value === null || value === undefined) {
    return null;
  }

  // Strictly increasing stamps: copies made in the same millisecond must not
  // overwrite each other, and a later copy must never sort before an earlier
  // one (pruning keeps the highest stamps).
  let stamp = Math.max(Date.now(), lastCorruptStamp + 1);
  while (storage.getItem(getCorruptBackupKey(key, stamp)) !== null) stamp += 1;
  lastCorruptStamp = stamp;
  const backupKey = getCorruptBackupKey(key, stamp);
  storage.setItem(backupKey, value);
  // setItem swallows quota errors; only report a copy that was really kept.
  if (storage.getItem(backupKey) !== value) {
    return null;
  }
  pruneCorruptBackups(key);

  unseenCorruptBackups = [...unseenCorruptBackups.filter((k) => k !== backupKey), backupKey];
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CORRUPT_BACKUP_EVENT, { detail: { key: backupKey } }));
  }

  return backupKey;
};

const isStorageValue = (value: unknown): boolean =>
  isRecord(value) && 'state' in value;

/**
 * JSON storage for Zustand `persist` with corrupt-value backup and
 * write de-duplication (unchanged state is not rewritten on every tick).
 */
export const createValidatedJSONStorage = <S>(): PersistStorage<S> => ({
  getItem: (name) => {
    const raw = getStorage().getItem(name);
    if (raw === null) {
      return null;
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      if (isStorageValue(parsed)) {
        return parsed as StorageValue<S>;
      }
    } catch {
      // Fall through to backup.
    }

    backupCorruptValue(name, raw);
    return null;
  },
  setItem: (name, value) => {
    const storage = getStorage();
    const serialized = JSON.stringify(value);
    if (storage.getItem(name) === serialized) {
      return;
    }
    storage.setItem(name, serialized);
  },
  removeItem: (name) => {
    getStorage().removeItem(name);
  },
});

type SalvageResult = { ok: true; value: unknown } | { ok: false };

const salvageValue = (schema: z.core.$ZodType, value: unknown): SalvageResult => {
  const direct = z.safeParse(schema, value);
  if (direct.success) {
    return { ok: true, value: direct.data };
  }

  const inner =
    schema instanceof z.ZodOptional || schema instanceof z.ZodNullable
      ? schema.unwrap()
      : schema;

  if (inner instanceof z.ZodArray && Array.isArray(value)) {
    const element: z.core.$ZodType = inner.element;
    const kept = value.flatMap((item: unknown) => {
      const result = z.safeParse(element, item);
      return result.success ? [result.data] : [];
    });
    const result = z.safeParse(inner, kept);
    return result.success ? { ok: true, value: result.data } : { ok: false };
  }

  if (inner instanceof z.ZodRecord && isRecord(value)) {
    const keyType: z.core.$ZodType = inner.keyType;
    const valueType: z.core.$ZodType = inner.valueType;
    const kept: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (!z.safeParse(keyType, key).success) continue;
      const result = z.safeParse(valueType, entry);
      if (result.success) {
        kept[key] = result.data;
      }
    }
    const result = z.safeParse(inner, kept);
    return result.success ? { ok: true, value: result.data } : { ok: false };
  }

  return { ok: false };
};

/**
 * Validate hydrated (already migrated) persisted state.
 *
 * Returns `undefined` when nothing usable is stored. When the data is
 * invalid, the raw stored value is backed up first and the valid parts are
 * returned so a single bad field does not wipe everything.
 */
export const validatePersisted = <S extends z.ZodObject>(
  key: string,
  schema: S,
  persisted: unknown
): Partial<z.infer<S>> | undefined => {
  if (persisted === undefined || persisted === null) {
    return undefined;
  }

  const full = schema.safeParse(persisted);
  if (full.success) {
    return full.data;
  }

  backupCorruptValue(key);

  if (!isRecord(persisted)) {
    return undefined;
  }

  const salvaged: Record<string, unknown> = {};
  for (const [field, fieldSchema] of Object.entries(schema.shape)) {
    if (!(field in persisted)) continue;
    const result = salvageValue(fieldSchema, persisted[field]);
    if (result.ok) {
      salvaged[field] = result.value;
    }
  }

  return salvaged as Partial<z.infer<S>>;
};

export { isRecord };
