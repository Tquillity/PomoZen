let quotaErrorHandler: (() => void) | null = null;
let storageErrorWarningShown = false;

export const setStorageQuotaErrorHandler = (handler: () => void) => {
  quotaErrorHandler = handler;
};

/** Called after every successful write (`value`) or removal (`null`). */
export type StorageWriteObserver = (key: string, value: string | null) => void;
let writeObserver: StorageWriteObserver | null = null;

/**
 * Observe writes made through the safe storage. The desktop app uses it to
 * mirror persisted stores to disk. Pass null to stop observing.
 */
export const setStorageWriteObserver = (observer: StorageWriteObserver | null) => {
  writeObserver = observer;
};

const notifyWrite = (key: string, value: string | null) => {
  if (!writeObserver) return;
  try {
    writeObserver(key, value);
  } catch {
    // An observer must never break a write.
  }
};

class MemoryStorage implements Storage {
  private map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

let storageFallbackWarningShown = false;
let storageFallbackActive = false;
export const STORAGE_FALLBACK_MESSAGE = 'Persistence disabled. Data will not be saved between sessions.';

/**
 * True when localStorage was unusable and data lives in memory only. The
 * fallback event fires while the stores are created, before the UI listens,
 * so the UI also checks this on mount.
 */
export const isStorageFallback = () => storageFallbackActive;

class SafeStorage implements Storage {
  private storage: Storage;

  constructor() {
    try {
      this.storage = localStorage;
      const probeKey = '__pomozen_storage_probe__';
      this.storage.setItem(probeKey, '1');
      this.storage.removeItem(probeKey);
    } catch {
      this.storage = new MemoryStorage();
      storageFallbackActive = true;
      if (!storageFallbackWarningShown && typeof window !== 'undefined') {
        storageFallbackWarningShown = true;
        window.dispatchEvent(new CustomEvent('storage-fallback', { 
          detail: { message: STORAGE_FALLBACK_MESSAGE }
        }));
      }
    }
  }

  get length(): number {
    return this.storage.length;
  }

  key(index: number): string | null {
    return this.storage.key(index);
  }

  getItem(key: string): string | null {
    try {
      return this.storage.getItem(key);
    } catch {
      return null;
    }
  }

  setItem(key: string, value: string): void {
    try {
      this.storage.setItem(key, value);
      notifyWrite(key, value);
    } catch (error) {
      const err = error as { code?: number; name?: string } | null;
      const isQuotaExceeded =
        !!err &&
        (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);

      if (isQuotaExceeded) {
        if (quotaErrorHandler) {
          quotaErrorHandler();
        }
        return;
      }
      if (!storageErrorWarningShown && typeof window !== 'undefined') {
        storageErrorWarningShown = true;
        window.dispatchEvent(new CustomEvent('storage-error', { 
          detail: { message: 'Storage write failed. Data may not be saved.', error: err?.name || 'Unknown error' }
        }));
      }
      return;
    }
  }

  removeItem(key: string): void {
    try {
      this.storage.removeItem(key);
      notifyWrite(key, null);
    } catch {
      // Best effort: ignore unsupported APIs / storage errors.
    }
  }

  clear(): void {
    try {
      this.storage.clear();
    } catch {
      // Best effort: ignore unsupported APIs / storage errors.
    }
  }
}

export const createSafeStorage = (): Storage => {
  return new SafeStorage();
};
