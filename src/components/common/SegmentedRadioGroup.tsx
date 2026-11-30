import { useId } from 'react';

interface SegmentedRadioGroupProps<T extends string | number> {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  legendClassName?: string;
}

/**
 * Row of segmented buttons built on native radio inputs, so arrow keys,
 * Home/End and a single Tab stop work as screen-reader users expect.
 */
export const SegmentedRadioGroup = <T extends string | number>({
  legend,
  options,
  value,
  onChange,
  legendClassName,
}: SegmentedRadioGroupProps<T>) => {
  const name = useId();
  return (
    <fieldset>
      <legend className={legendClassName}>{legend}</legend>
      <div className="app-segmented flex gap-1">
        {options.map((option) => {
          const id = `${name}-${option.value}`;
          const checked = option.value === value;
          return (
            <label
              key={option.value}
              htmlFor={id}
              className={`flex-1 cursor-pointer rounded-lg px-1 py-1.5 text-center text-xs sm:text-sm font-semibold text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-white/70 ${
                checked ? 'bg-white/30' : 'bg-white/10 hover:bg-white/20'
              }`}
            >
              <input
                id={id}
                type="radio"
                name={name}
                value={String(option.value)}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
};
