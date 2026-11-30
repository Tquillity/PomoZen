import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { BREAK_CATEGORIES, getBreakCategoryInfo } from '../../utils/breakIdeas';
import type { BreakCategory } from '../../utils/breakIdeas';
import { BreakCategoryIcon } from './BreakCategoryIcon';

interface BreakCategoryPickerProps {
  value: BreakCategory;
  onChange: (category: BreakCategory) => void;
}

/**
 * Dropdown of break categories with icons (WAI-ARIA select-only combobox):
 * Enter, Space or the arrow keys open it; arrows, Home and End move; Enter
 * picks; Escape or Tab closes.
 */
export const BreakCategoryPicker = ({ value, onChange }: BreakCategoryPickerProps) => {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() => BREAK_CATEGORIES.findIndex((c) => c.id === value));
  const rootRef = useRef<HTMLDivElement>(null);
  const current = getBreakCategoryInfo(value);
  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-opt-${index}`;

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    document.getElementById(optionId(activeIndex))?.scrollIntoView?.({ block: 'nearest' });
    // optionId only depends on the stable id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeIndex]);

  const open = () => {
    setActiveIndex(Math.max(0, BREAK_CATEGORIES.findIndex((c) => c.id === value)));
    setIsOpen(true);
  };

  const pick = (index: number) => {
    const category = BREAK_CATEGORIES[index];
    if (category) onChange(category.id);
    setIsOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const last = BREAK_CATEGORIES.length - 1;
    if (!isOpen) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        open();
      }
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActiveIndex((i) => Math.min(last, i + 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActiveIndex((i) => Math.max(0, i - 1));
        break;
      case 'Home':
        event.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        event.preventDefault();
        setActiveIndex(last);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        pick(activeIndex);
        break;
      case 'Escape':
        event.preventDefault();
        setIsOpen(false);
        break;
      case 'Tab':
        setIsOpen(false);
        break;
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <span id={`${id}-label`} className="sr-only">
        Type of break ideas
      </span>
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-activedescendant={isOpen ? optionId(activeIndex) : undefined}
        onClick={() => (isOpen ? setIsOpen(false) : open())}
        onKeyDown={onKeyDown}
        className="flex items-center gap-1.5 rounded-full bg-white/15 py-1 pl-2.5 pr-2 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
      >
        <BreakCategoryIcon category={current.id} className="h-3.5 w-3.5" />
        <span id={`${id}-value`}>{current.label}</span>
        <svg viewBox="0 0 20 20" fill="currentColor" className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true">
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </button>

      {isOpen && (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={`${id}-label`}
          className="absolute left-0 z-30 mt-2 max-h-80 w-64 overflow-y-auto rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-menu)] p-1.5 shadow-[var(--surface-shadow)]"
        >
          {BREAK_CATEGORIES.map((category, index) => {
            const selected = category.id === value;
            const active = index === activeIndex;
            return (
              <li
                key={category.id}
                id={optionId(index)}
                role="option"
                aria-selected={selected}
                onPointerEnter={() => setActiveIndex(index)}
                onClick={() => pick(index)}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl px-2.5 py-2 text-white ${active ? 'bg-white/15' : ''}`}
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <BreakCategoryIcon category={category.id} className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{category.label}</span>
                  <span className="block text-xs text-white/70">{category.description}</span>
                </span>
                {selected && (
                  <svg viewBox="0 0 20 20" fill="currentColor" className="mt-1 h-4 w-4 shrink-0" aria-hidden="true">
                    <path fillRule="evenodd" d="M16.7 5.3a1 1 0 010 1.4l-8 8a1 1 0 01-1.4 0l-4-4a1 1 0 111.4-1.4L8 12.58l7.3-7.3a1 1 0 011.4 0z" clipRule="evenodd" />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
