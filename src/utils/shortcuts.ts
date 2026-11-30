/** Keyboard shortcuts, shown in the cheat sheet and as palette hints. */
export interface ShortcutInfo {
  id: string;
  keys: readonly string[];
  description: string;
}

export const SHORTCUTS: readonly ShortcutInfo[] = [
  { id: 'palette', keys: ['Ctrl', 'K'], description: 'Open the command palette (Cmd+K on Mac)' },
  { id: 'toggle', keys: ['Space'], description: 'Start or pause the timer' },
  { id: 'reset', keys: ['R'], description: 'Reset the timer' },
  { id: 'skip', keys: ['S'], description: 'Skip to the next session' },
  { id: 'mode-pomodoro', keys: ['1'], description: 'Switch to focus (pomodoro)' },
  { id: 'mode-short', keys: ['2'], description: 'Switch to short break' },
  { id: 'mode-long', keys: ['3'], description: 'Switch to long break' },
  { id: 'mode-flow', keys: ['4'], description: 'Switch to Flow (count-up focus)' },
  { id: 'new-task', keys: ['N'], description: 'Add a new task' },
  { id: 'focus-mode', keys: ['F'], description: 'Toggle focus mode' },
  { id: 'sound', keys: ['M'], description: 'Toggle sound effects' },
  { id: 'reorder', keys: ['Alt', '↑ / ↓'], description: 'Move the focused task up or down' },
  { id: 'cheat-sheet', keys: ['?'], description: 'Show this list of shortcuts' },
];

export const getShortcutLabel = (id: string): string | undefined =>
  SHORTCUTS.find((s) => s.id === id)?.keys.join('+');
