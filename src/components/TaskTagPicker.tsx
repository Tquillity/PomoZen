import { useEffect, useId, useRef, useState } from 'react';
import { tagColorVar, useTagStore } from '../store/useTagStore';
import { useTaskStore } from '../store/useTaskStore';
import type { Task } from '../types';

/**
 * Tag chips for a task plus a small popover to assign tags. Renders nothing
 * when the user has not created any tags (manage them in Settings).
 */
export const TaskTagPicker = ({ task }: { task: Task }) => {
  const tags = useTagStore((state) => state.tags);
  const setTaskTags = useTaskStore((state) => state.setTaskTags);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!isOpen) return;
    const handlePointer = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  if (tags.length === 0) return null;

  const assigned = tags.filter((t) => task.tagIds?.includes(t.id));
  const toggle = (tagId: string) => {
    const current = task.tagIds ?? [];
    setTaskTags(task.id, current.includes(tagId) ? current.filter((id) => id !== tagId) : [...current, tagId]);
  };

  return (
    <div ref={containerRef} className="relative flex flex-wrap items-center gap-1">
      {assigned.map((t) => (
        <span key={t.id} className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[10px] text-white/90">
          <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: tagColorVar(t.color) }} />
          {t.name}
        </span>
      ))}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-controls={popoverId}
        aria-label={`Tags for ${task.title}`}
        className="rounded-full border border-white/20 px-2 py-0.5 text-[10px] text-white/80 hover:bg-white/10"
      >
        {assigned.length === 0 ? '+ Tag' : 'Edit'}
      </button>
      {isOpen && (
        <fieldset
          id={popoverId}
          className="absolute left-0 top-full z-30 mt-1 w-48 rounded-xl border border-white/10 bg-(--surface-menu) p-2 shadow-2xl"
        >
          <legend className="sr-only">Tags for {task.title}</legend>
          {tags.map((t) => (
            <label key={t.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-white hover:bg-white/10">
              <input type="checkbox" checked={task.tagIds?.includes(t.id) ?? false} onChange={() => toggle(t.id)} />
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: tagColorVar(t.color) }} />
              <span className="truncate">{t.name}</span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
};
