import type { Update } from '@tauri-apps/plugin-updater';

import { useUpdateStore } from '../store/useUpdateStore';

const FIRST_CHECK_DELAY_MS = 5_000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

let pendingUpdate: Update | null = null;
let started = false;

export const isDesktopApp = (): boolean =>
  import.meta.env.MODE === 'desktop' &&
  typeof window !== 'undefined' &&
  '__TAURI_INTERNALS__' in window;

/**
 * Asks GitHub Releases whether a newer signed build exists. This is the only
 * network request the desktop app makes, and it sends no user data.
 */
export async function checkForUpdates(): Promise<void> {
  if (!isDesktopApp()) return;
  const store = useUpdateStore.getState();
  if (store.status === 'downloading' || store.status === 'ready') return;

  store.setState({ status: 'checking', error: null });
  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    const update = await check();
    if (update) {
      pendingUpdate = update;
      store.setState({
        status: 'available',
        version: update.version,
        notes: update.body ?? null,
        dismissed: false,
      });
    } else {
      store.setState({ status: 'idle' });
    }
  } catch (err) {
    // Offline or GitHub unreachable: stay quiet, try again later.
    store.setState({ status: 'idle', error: err instanceof Error ? err.message : String(err) });
  }
}

export async function installUpdate(): Promise<void> {
  const store = useUpdateStore.getState();
  if (!pendingUpdate) return;

  let total = 0;
  let downloaded = 0;
  store.setState({ status: 'downloading', progress: 0, error: null });
  try {
    await pendingUpdate.downloadAndInstall((event) => {
      if (event.event === 'Started') {
        total = event.data.contentLength ?? 0;
      } else if (event.event === 'Progress') {
        downloaded += event.data.chunkLength;
        if (total > 0) {
          useUpdateStore.getState().setState({ progress: Math.min(100, Math.round((downloaded / total) * 100)) });
        }
      } else if (event.event === 'Finished') {
        useUpdateStore.getState().setState({ progress: 100 });
      }
    });
    store.setState({ status: 'ready' });
    const { relaunch } = await import('@tauri-apps/plugin-process');
    await relaunch();
  } catch (err) {
    store.setState({ status: 'error', error: err instanceof Error ? err.message : String(err) });
  }
}

export function dismissUpdate(): void {
  useUpdateStore.getState().setState({ dismissed: true });
}

export function startUpdateChecks(): void {
  if (started || !isDesktopApp()) return;
  started = true;
  window.setTimeout(() => void checkForUpdates(), FIRST_CHECK_DELAY_MS);
  window.setInterval(() => void checkForUpdates(), CHECK_INTERVAL_MS);
}
