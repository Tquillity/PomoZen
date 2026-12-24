import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useUIStore } from '../../store/useUIStore';
import { useTimeStore } from '../../store/useTimeStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { buildCommands } from '../../services/command.service';
import type { AppCommandHandlers, PaletteCommand } from '../../services/command.service';
import { fuzzyFilter } from '../../utils/fuzzyMatch';
import { cn } from '../../utils/cn';

interface CommandPaletteProps {
  handlers: AppCommandHandlers;
}

/** Ctrl/Cmd+K command palette: an accessible combobox inside a modal dialog. */
export const CommandPalette = ({ handlers }: CommandPaletteProps) => {
  const isOpen = useUIStore((state) => state.isCommandPaletteOpen);
  const close = useUIStore((state) => state.closeCommandPalette);
  if (!isOpen) return null;
  return <CommandPaletteDialog handlers={handlers} onClose={close} />;
};

interface CommandPaletteDialogProps {
  handlers: AppCommandHandlers;
  onClose: () => void;
}

const CommandPaletteDialog = ({ handlers, onClose }: CommandPaletteDialogProps) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const restoredRef = useRef(false);
  const baseId = useId();
  const listId = `${baseId}-list`;

  const isRunning = useTimeStore((state) => state.isRunning);
  const mode = useTimeStore((state) => state.mode);
  const zenModeEnabled = useSettingsStore((state) => state.zenModeEnabled);
  const isFocusMode = useSettingsStore((state) => state.isFocusMode);

  const commands = buildCommands(handlers, { isRunning, mode, zenModeEnabled, isFocusMode });
  const results = fuzzyFilter(commands, query);
  const safeIndex = results.length === 0 ? -1 : Math.min(activeIndex, results.length - 1);
  const activeOptionId = safeIndex >= 0 ? `${baseId}-opt-${results[safeIndex].id}` : undefined;

  /** Hand focus back to where the user was, before anything else moves it. */
  const restoreFocus = () => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    document.getElementById('root')?.removeAttribute('inert');
    const trigger = triggerRef.current;
    if (trigger && document.contains(trigger)) trigger.focus();
  };

  useEffect(() => {
    // StrictMode runs mount, cleanup, mount: reset so the real close restores.
    restoredRef.current = false;
    triggerRef.current = document.activeElement as HTMLElement | null;
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    inputRef.current?.focus();
    return () => {
      restoreFocus();
    };
    // Runs once per open; restoreFocus only reads refs.
  }, []);

  useEffect(() => {
    if (!activeOptionId) return;
    const option = document.getElementById(activeOptionId);
    option?.scrollIntoView?.({ block: 'nearest' });
  }, [activeOptionId]);

  const runCommand = (command: PaletteCommand) => {
    restoreFocus();
    onClose();
    command.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (results.length > 0) setActiveIndex((safeIndex + 1) % results.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (results.length > 0) setActiveIndex((safeIndex - 1 + results.length) % results.length);
        break;
      case 'PageDown':
      case 'End':
        if (e.key === 'End' && !e.ctrlKey) break;
        e.preventDefault();
        if (results.length > 0) setActiveIndex(results.length - 1);
        break;
      case 'PageUp':
      case 'Home':
        if (e.key === 'Home' && !e.ctrlKey) break;
        e.preventDefault();
        setActiveIndex(0);
        break;
      case 'Enter':
        e.preventDefault();
        if (safeIndex >= 0) runCommand(results[safeIndex]);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        onClose();
        break;
      case 'Tab':
        // The input is the only focus stop; keep focus inside the dialog.
        e.preventDefault();
        break;
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-60 flex items-start justify-center bg-black/60 backdrop-blur-sm p-4 pt-[12vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="app-modal-shell w-full max-w-lg rounded-[22px] overflow-hidden bg-(--theme-primary) text-white shadow-2xl"
      >
        <div className="border-b border-white/10 p-3">
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Search commands"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeOptionId}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a command…"
            className="w-full bg-black/25 text-white placeholder-white/60 px-3.5 py-2.5 rounded-xl text-base border border-white/10 focus:border-white/40 focus:outline-none"
          />
        </div>
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Commands"
          className="max-h-[50vh] overflow-y-auto custom-scrollbar p-2"
        >
          {results.map((command, index) => (
            <li
              key={command.id}
              id={`${baseId}-opt-${command.id}`}
              role="option"
              aria-selected={index === safeIndex}
              onMouseMove={() => {
                if (index !== safeIndex) setActiveIndex(index);
              }}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => runCommand(command)}
              className={cn(
                'flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm',
                index === safeIndex ? 'bg-white/20 outline-2 outline-white/60' : 'hover:bg-white/10'
              )}
            >
              <span>{command.label}</span>
              {command.shortcut && (
                <kbd className="shrink-0 rounded-md border border-white/20 bg-black/20 px-1.5 py-0.5 font-mono text-[11px] text-white/85">
                  {command.shortcut}
                </kbd>
              )}
            </li>
          ))}
        </ul>
        {results.length === 0 && (
          <p className="px-5 pb-4 text-sm text-white/80">No matching commands.</p>
        )}
        <p className="sr-only" aria-live="polite">
          {results.length === 1 ? '1 command' : `${results.length} commands`}
        </p>
      </div>
    </div>,
    document.body
  );
};
