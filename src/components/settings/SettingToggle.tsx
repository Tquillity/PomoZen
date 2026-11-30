import { cn } from '../../utils/cn';

interface SettingToggleProps {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onToggle: () => void;
}

/** On/off switch matching the existing settings rows. */
export const SettingToggle = ({ id, label, description, checked, onToggle }: SettingToggleProps) => (
  <div className="flex justify-between items-center gap-4 rounded-xl bg-black/20 px-3 py-2.5">
    <div>
      <label htmlFor={id} className="font-medium text-white">{label}</label>
      {description && (
        <p id={`${id}-description`} className="text-xs text-white/75 mt-0.5">{description}</p>
      )}
    </div>
    <button
      id={id}
      type="button"
      onClick={onToggle}
      className={cn(
        "w-12 h-6 shrink-0 rounded-full transition-colors relative cursor-pointer",
        checked ? "bg-(--toggle-on)" : "bg-(--toggle-off)"
      )}
      aria-pressed={checked}
      aria-describedby={description ? `${id}-description` : undefined}
    >
      <div className={cn(
        "w-4 h-4 bg-white rounded-full absolute top-1 transition-transform",
        checked ? "left-7" : "left-1"
      )} />
    </button>
  </div>
);
