import { useState } from 'react';
import { TAG_COLORS, TAG_NAME_MAX, tagColorVar, useTagStore } from '../../store/useTagStore';
import { useSessionStore } from '../../store/useSessionStore';
import { cn } from '../../utils/cn';
import type { Tag, TagColor } from '../../types';

const inputClass =
  'min-w-0 flex-1 bg-white/10 text-white text-sm px-3 py-2 rounded-xl border border-white/20 focus:outline-none focus:border-white/50 placeholder-white/60';

const ColorPicker = ({ value, onChange, label }: { value: TagColor; onChange: (c: TagColor) => void; label: string }) => (
  <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
    {TAG_COLORS.map((color) => (
      <button
        key={color}
        type="button"
        role="radio"
        aria-checked={value === color}
        aria-label={color}
        title={color}
        onClick={() => onChange(color)}
        className={cn(
          'h-6 w-6 rounded-full border-2 transition-transform',
          value === color ? 'border-white scale-110' : 'border-transparent'
        )}
        style={{ background: tagColorVar(color) }}
      />
    ))}
  </div>
);

const TagRow = ({ tag }: { tag: Tag }) => {
  const renameTag = useTagStore((state) => state.renameTag);
  const setTagColor = useTagStore((state) => state.setTagColor);
  const deleteTag = useTagStore((state) => state.deleteTag);
  const [name, setName] = useState(tag.name);
  const [error, setError] = useState<string | null>(null);

  const commit = () => {
    if (name.trim() === tag.name) return;
    if (renameTag(tag.id, name)) {
      setError(null);
    } else {
      setError('Name is empty or already used.');
      setName(tag.name);
    }
  };

  return (
    <li className="flex flex-col gap-2 rounded-xl bg-black/20 p-2.5">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: tagColorVar(tag.color) }} />
        <label htmlFor={`tag-name-${tag.id}`} className="sr-only">Rename tag {tag.name}</label>
        <input
          id={`tag-name-${tag.id}`}
          value={name}
          maxLength={TAG_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
          }}
          className={inputClass}
        />
        <button
          type="button"
          onClick={() => {
            if (confirm(`Delete tag "${tag.name}"? It is removed from all tasks and logged sessions.`)) deleteTag(tag.id);
          }}
          className="text-xs text-(--danger-text) px-2 py-1.5 rounded-lg hover:bg-(--danger-bg-soft)"
          aria-label={`Delete tag ${tag.name}`}
        >
          Delete
        </button>
      </div>
      <ColorPicker value={tag.color} onChange={(c) => setTagColor(tag.id, c)} label={`Colour for ${tag.name}`} />
      {error && <p role="alert" className="text-xs text-(--danger-text)">{error}</p>}
    </li>
  );
};

/** Settings section: tags (projects) and the post-focus reflection prompt. */
export const InsightsSettings = () => {
  const tags = useTagStore((state) => state.tags);
  const addTag = useTagStore((state) => state.addTag);
  const reflectionPromptEnabled = useSessionStore((state) => state.reflectionPromptEnabled);
  const setReflectionPromptEnabled = useSessionStore((state) => state.setReflectionPromptEnabled);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<TagColor>(TAG_COLORS[0]);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (addTag(newName, newColor)) {
      setNewName('');
      setError(null);
      setNewColor(TAG_COLORS[(TAG_COLORS.indexOf(newColor) + 1) % TAG_COLORS.length]);
    } else {
      setError('That tag already exists or the tag limit is reached.');
    }
  };

  return (
    <div className="app-modal-section app-subsurface rounded-[24px] p-4 sm:p-5">
      <h3 className="app-modal-section-title">Tags & Reflection</h3>

      <div className="flex justify-between items-center gap-4 rounded-xl bg-black/20 px-3 py-2.5">
        <label htmlFor="toggle-reflection" className="font-medium text-white">
          Ask how a focus session went
        </label>
        <button
          id="toggle-reflection"
          type="button"
          onClick={() => setReflectionPromptEnabled(!reflectionPromptEnabled)}
          className={cn(
            'w-12 h-6 rounded-full transition-colors relative cursor-pointer shrink-0',
            reflectionPromptEnabled ? 'bg-(--toggle-on)' : 'bg-(--toggle-off)'
          )}
          aria-pressed={reflectionPromptEnabled}
          aria-label="Toggle post-focus reflection"
        >
          <div className={cn('w-4 h-4 bg-white rounded-full absolute top-1 transition-transform', reflectionPromptEnabled ? 'left-7' : 'left-1')} />
        </button>
      </div>

      <form onSubmit={handleAdd} className="flex flex-col gap-2">
        <div className="flex gap-2">
          <label htmlFor="new-tag-name" className="sr-only">New tag name</label>
          <input
            id="new-tag-name"
            value={newName}
            maxLength={TAG_NAME_MAX}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New tag or project (e.g. Thesis)"
            className={inputClass}
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="bg-white/20 hover:bg-white/30 text-white text-sm px-3 rounded-xl disabled:opacity-50 transition-colors"
          >
            Add
          </button>
        </div>
        <ColorPicker value={newColor} onChange={setNewColor} label="Colour for the new tag" />
        {error && <p role="alert" className="text-xs text-(--danger-text)">{error}</p>}
      </form>

      {tags.length > 0 ? (
        <ul className="flex flex-col gap-2" aria-label="Your tags">
          {tags.map((tag) => (
            <TagRow key={tag.id} tag={tag} />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-white/70">No tags yet. Tags you add here can be assigned to tasks from the task list.</p>
      )}
    </div>
  );
};
