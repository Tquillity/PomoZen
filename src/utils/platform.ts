/**
 * True when running inside the Tauri desktop build (`vite --mode desktop`).
 * Resolved at build time, so web-only code paths are tree-shaken out of the
 * desktop bundle and vice versa.
 */
export const IS_DESKTOP = import.meta.env.MODE === 'desktop';
