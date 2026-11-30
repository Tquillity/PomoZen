/**
 * @fileoverview Native "Save as" for exports in the desktop app. WebView
 * downloads are unreliable (WebKitGTK ignores them), so Rust shows the
 * system dialog and writes the file.
 */

import { invoke } from '@tauri-apps/api/core';

export const saveTextFileDesktop = async (fileName: string, contents: string): Promise<boolean> => {
  try {
    return await invoke<boolean>('save_text_file', { fileName, contents });
  } catch {
    window.dispatchEvent(
      new CustomEvent('storage-error', { detail: { message: 'Could not save the file.' } })
    );
    return false;
  }
};
