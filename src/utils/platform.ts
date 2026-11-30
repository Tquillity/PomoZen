/**
 * Desktop (Tauri) detection. `import.meta.env.MODE` is replaced at build
 * time, so on the web build every desktop-only branch is dead code and gets
 * removed from the bundle.
 */
export const IS_DESKTOP_BUILD = import.meta.env.MODE === 'desktop';

/** True inside the Tauri desktop app. */
export const isTauriRuntime = (): boolean =>
  IS_DESKTOP_BUILD && typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** True in the always-on-top mini timer window (`index.html#mini`). */
export const isMiniWindow = (): boolean =>
  IS_DESKTOP_BUILD &&
  typeof window !== 'undefined' &&
  (window.location.hash === '#mini' || new URLSearchParams(window.location.search).has('mini'));

/** Alias used by UI code. */
export const IS_DESKTOP = IS_DESKTOP_BUILD;
