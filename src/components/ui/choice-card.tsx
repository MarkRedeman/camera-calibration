import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { tv } from 'tailwind-variants';

const choiceCard = tv({
  slots: {
    root: 'rounded-lg border text-left transition-colors disabled:cursor-not-allowed',
    header: 'flex items-center justify-between',
    title: 'text-sm font-semibold text-ink',
    indicator: 'grid size-5 place-items-center rounded-full border',
    check: 'size-3.5 text-accent',
    tag: 'mt-1 block text-xs font-medium text-accent',
    description: 'block text-xs leading-5 text-ink-mute',
  },
  variants: {
    selected: {
      true: {
        root: 'border-ink/50 bg-surface',
      },
      false: {
        root: 'border-line/70 bg-paper/40 hover:border-ink/25 hover:bg-surface/70',
      },
    },
    size: {
      md: {
        root: 'p-4',
        header: 'gap-3',
        description: 'mt-2',
      },
      sm: {
        root: 'px-3.5 py-3',
        header: 'gap-2',
        description: 'mt-1',
      },
    },
    indicator: {
      radio: {
        indicator: '',
      },
      check: {
        indicator: 'border-0 bg-transparent',
      },
    },
  },
  compoundVariants: [
    {
      selected: true,
      indicator: 'radio',
      class: { indicator: 'border-ink bg-ink text-surface' },
    },
    {
      selected: false,
      indicator: 'radio',
      class: { indicator: 'border-line-strong text-transparent' },
    },
    {
      selected: true,
      indicator: 'check',
      class: { check: 'opacity-100' },
    },
    {
      selected: false,
      indicator: 'check',
      class: { check: 'opacity-0' },
    },
  ],
  defaultVariants: {
    selected: false,
    size: 'md',
    indicator: 'radio',
  },
});

export interface ChoiceCardProps {
  title: ReactNode;
  description?: ReactNode;
  tag?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  indicator?: 'radio' | 'check';
  size?: 'sm' | 'md';
  role?: 'radio';
  onClick: () => void;
  className?: string;
}

export function ChoiceCard({
  title,
  description,
  tag,
  selected = false,
  disabled = false,
  indicator = 'radio',
  size = 'md',
  role,
  onClick,
  className,
}: ChoiceCardProps) {
  const slots = choiceCard({ selected, size, indicator });
  return (
    <button
      type="button"
      role={role}
      aria-checked={role === 'radio' ? selected : undefined}
      disabled={disabled}
      onClick={onClick}
      className={slots.root({ class: className })}
    >
      <span className={slots.header()}>
        <span className={slots.title()}>{title}</span>
        {indicator === 'radio' ? (
          <span className={slots.indicator()}>
            <Check className="size-3" aria-hidden />
          </span>
        ) : (
          <Check className={slots.check()} aria-hidden />
        )}
      </span>
      {tag && <span className={slots.tag()}>{tag}</span>}
      {description && <span className={slots.description()}>{description}</span>}
    </button>
  );
}
