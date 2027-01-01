import type { LucideIcon } from 'lucide-react';
import { tv } from 'tailwind-variants';
import { moveChoice } from './moveChoice';

const segmented = tv({
  slots: {
    root: 'inline-flex flex-wrap rounded-full border border-line/70 p-1',
    item: 'inline-flex items-center rounded-full font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-35',
  },
  variants: {
    size: {
      sm: {
        root: 'gap-0 bg-paper/70',
        item: 'gap-1.5 px-3 py-1.5 text-xs',
      },
      md: {
        root: 'gap-1 bg-paper/60',
        item: 'h-9 gap-2 px-3.5 text-xs',
      },
    },
    active: {
      true: {
        item: 'bg-ink text-surface',
      },
      false: {
        item: 'text-ink-mute hover:bg-paper-deep hover:text-ink',
      },
    },
  },
  defaultVariants: {
    size: 'md',
    active: false,
  },
});

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  ariaLabel: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  role?: 'radiogroup' | 'tablist';
  size?: 'sm' | 'md';
  className?: string;
}

export function SegmentedControl<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  role = 'radiogroup',
  size = 'md',
  className,
}: SegmentedControlProps<T>) {
  const root = segmented({ size });
  return (
    <div role={role} aria-label={ariaLabel} className={root.root({ class: className })}>
      {options.map((option) => {
        const Icon = option.icon;
        const active = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role={role === 'tablist' ? 'tab' : 'radio'}
            aria-selected={role === 'tablist' ? active : undefined}
            aria-checked={role === 'radiogroup' ? active : undefined}
            disabled={option.disabled}
            tabIndex={active ? 0 : -1}
            onKeyDown={moveChoice}
            onClick={() => onChange(option.id)}
            className={segmented({ size, active }).item()}
          >
            {Icon && <Icon className="size-3.5" aria-hidden />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
