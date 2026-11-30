/**
 * @fileoverview "Updated to vX" after an auto-update: remembers the last
 * version the user has seen and fetches that release's notes on demand
 * (through Rust, so the webview CSP stays strict).
 *
 * @module releaseNotes.service
 */

import { invoke } from '@tauri-apps/api/core';

export const LAST_SEEN_VERSION_KEY = 'pomozen-last-seen-version';

/** Keys written by any earlier PomoZen version (existing install). */
const hasEarlierData = (storage: Storage): boolean => {
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key && key.startsWith('pomo-')) return true;
  }
  return false;
};

/**
 * Records `current` as seen. Returns `current` when this is the first launch
 * after an update (once), otherwise null. A fresh install shows nothing; an
 * install that predates this feature counts as updated.
 */
export const detectJustUpdated = (current: string, storage: Storage = localStorage): string | null => {
  try {
    const lastSeen = storage.getItem(LAST_SEEN_VERSION_KEY);
    if (lastSeen === current) return null;
    const updated = lastSeen !== null || hasEarlierData(storage);
    storage.setItem(LAST_SEEN_VERSION_KEY, current);
    return updated ? current : null;
  } catch {
    return null;
  }
};

export const getAppVersion = async (): Promise<string | null> => {
  try {
    const settings = await invoke<{ version: string }>('get_desktop_settings');
    return settings.version;
  } catch {
    return null;
  }
};

/** Notes of the given release from GitHub; null when offline or missing. */
export const fetchReleaseNotes = async (version: string): Promise<string | null> => {
  try {
    return await invoke<string | null>('fetch_release_notes', { version });
  } catch {
    return null;
  }
};
