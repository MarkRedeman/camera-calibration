import type { ReactNode } from 'react';
import { tv } from 'tailwind-variants';

const disclosure = tv({
  slots: {
    root: 'border bg-paper/40',
    summary: 'cursor-pointer font-medium text-ink-soft',
    body: '',
  },
  variants: {
    size: {
      md: {
        root: 'rounded-xl border-line/70 px-4 py-3',
        summary: 'text-sm',
        body: 'mt-4',
      },
      sm: {
        root: 'rounded-lg border-line/60 bg-paper/30 px-3.5 py-2.5',
        summary: 'text-xs text-ink-mid',
        body: 'mt-3',
      },
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

export function Disclosure({
  summary,
  size = 'md',
  children,
  className,
  contentClassName,
}: {
  summary: ReactNode;
  size?: 'sm' | 'md';
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  const slots = disclosure({ size });
  return (
    <details className={slots.root({ class: className })}>
      <summary className={slots.summary()}>{summary}</summary>
      <div className={slots.body({ class: contentClassName })}>{children}</div>
    </details>
  );
}
