/**
 * @fileoverview Transient UI state shared between the keyboard shortcuts and
 * the overlays they open. Not persisted.
 *
 * @module useUIStore
 */

import { create } from 'zustand';

interface UIState {
  isCommandPaletteOpen: boolean;
  isCheatSheetOpen: boolean;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  openCheatSheet: () => void;
  closeCheatSheet: () => void;
}

export const useUIStore = create<UIState>()((set) => ({
  isCommandPaletteOpen: false,
  isCheatSheetOpen: false,
  openCommandPalette: () => set({ isCommandPaletteOpen: true, isCheatSheetOpen: false }),
  closeCommandPalette: () => set({ isCommandPaletteOpen: false }),
  openCheatSheet: () => set({ isCheatSheetOpen: true, isCommandPaletteOpen: false }),
  closeCheatSheet: () => set({ isCheatSheetOpen: false }),
}));
