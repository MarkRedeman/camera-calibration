import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';
import { tv, type VariantProps } from 'tailwind-variants';
import { cn } from '@/lib/cn';

const button = tv({
  base: 'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-sans font-semibold leading-none tracking-[-0.01em] transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-45',
  variants: {
    variant: {
      primary:
        'border border-accent-bright bg-accent-bright text-paper hover:border-accent hover:bg-accent active:bg-accent-deep',
      secondary: 'border border-line bg-surface text-ink hover:border-ink/35 hover:bg-paper-deep',
      ghost: 'text-ink-mute hover:bg-ink/[0.06] hover:text-ink',
      danger: 'border border-danger/25 bg-danger-soft text-danger hover:border-danger/50 hover:bg-danger/10',
      quiet: 'border border-line/70 bg-paper text-ink-soft hover:border-ink/30 hover:bg-surface',
    },
    size: {
      sm: 'h-8 px-3 text-[0.8rem]',
      md: 'h-10 px-4 text-sm',
      lg: 'h-12 px-5 text-[0.95rem]',
    },
  },
  defaultVariants: {
    variant: 'primary',
    size: 'md',
  },
});

export type ButtonVariant = NonNullable<VariantProps<typeof button>['variant']>;
export type ButtonSize = NonNullable<VariantProps<typeof button>['size']>;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  iconAfter?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  iconAfter,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      data-variant={variant}
      aria-busy={loading || undefined}
      className={button({ variant, size, class: className })}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
      {!loading && iconAfter}
    </button>
  );
}

const panel = tv({
  base: 'panel',
  variants: {
    padded: {
      true: 'p-5 sm:p-6',
      false: '',
    },
  },
  defaultVariants: {
    padded: true,
  },
});

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
}

export function Panel({ className, padded = true, ...rest }: PanelProps) {
  return <div className={panel({ padded, class: className })} {...rest} />;
}

export type Tone = 'neutral' | 'signal' | 'amber' | 'danger' | 'muted';

const badge = tv({
  base: 'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-sans text-[0.7rem] font-medium leading-4',
  variants: {
    tone: {
      neutral: 'border-line bg-paper text-ink-soft',
      signal: 'border-accent/25 bg-accent-soft text-accent',
      amber: 'border-warn/25 bg-warn/10 text-warn',
      danger: 'border-danger/25 bg-danger-soft text-danger',
      muted: 'border-line/60 bg-paper text-ink-mute',
    },
  },
  defaultVariants: {
    tone: 'neutral',
  },
});

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return <span className={badge({ tone, class: className })}>{children}</span>;
}

const statusDot = tv({
  slots: {
    root: 'relative inline-flex size-2',
    ping: 'absolute inline-flex size-full animate-ping rounded-full opacity-50',
    dot: 'relative inline-flex size-2 rounded-full',
  },
  variants: {
    tone: {
      neutral: { ping: 'bg-ink-mute', dot: 'bg-ink-mute' },
      signal: { ping: 'bg-accent-bright', dot: 'bg-accent-bright' },
      amber: { ping: 'bg-warn', dot: 'bg-warn' },
      danger: { ping: 'bg-danger', dot: 'bg-danger' },
      muted: { ping: 'bg-ink-faint', dot: 'bg-ink-faint' },
    },
  },
  defaultVariants: {
    tone: 'signal',
  },
});

export function StatusDot({ tone = 'signal', pulse = false }: { tone?: Tone; pulse?: boolean }) {
  const slots = statusDot({ tone });
  return (
    <span className={slots.root()} aria-hidden>
      {pulse && <span className={slots.ping()} />}
      <span className={slots.dot()} />
    </span>
  );
}

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  tone?: 'info' | 'warning' | 'danger' | 'success';
  title?: string;
  icon?: ReactNode;
  action?: ReactNode;
}

const alert = tv({
  base: 'flex gap-3 rounded-xl border p-3.5 text-sm',
  variants: {
    tone: {
      info: 'border-teal/20 bg-teal/10 text-ink-soft',
      warning: 'border-warn/25 bg-warn/10 text-ink-soft',
      danger: 'border-danger/25 bg-danger-soft text-ink-soft',
      success: 'border-teal/25 bg-teal/10 text-ink-soft',
    },
  },
  defaultVariants: {
    tone: 'info',
  },
});

export function Alert({ tone = 'info', title, icon, action, className, children, ...rest }: AlertProps) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={alert({ tone, class: className })}
      {...rest}
    >
      {icon && <span className="mt-0.5 shrink-0 opacity-80">{icon}</span>}
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold leading-5 text-ink">{title}</p>}
        {children && <div className={cn('leading-5 opacity-85', title && 'mt-0.5')}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

const spinner = tv({
  base: 'size-4 animate-spin text-accent-bright',
});

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={spinner({ class: className })} aria-hidden />;
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="num inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-paper px-1.5 text-xs text-ink-mute">
      {children}
    </kbd>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  children,
  actions,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        {eyebrow && <p className="eyebrow text-accent">{eyebrow}</p>}
        <h1 tabIndex={-1} className="mt-1 max-w-3xl text-balance text-[1.85rem] font-semibold leading-[1.05] tracking-[-0.035em] text-ink outline-none sm:text-[2.35rem]">
          {title}
        </h1>
        {children && <div className="mt-3 max-w-2xl text-[0.95rem] leading-6 text-ink-mute">{children}</div>}
      </div>
      {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 max-sm:w-full">{actions}</div>}
    </div>
  );
}

const emptyState = tv({
  base: 'flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-paper/60 px-6 py-10 text-center',
});

export function EmptyState({
  icon,
  title,
  children,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={emptyState({ class: className })}>
      {icon && (
        <div className="mb-3 flex size-11 items-center justify-center rounded-xl border border-line/70 bg-surface text-accent">
          {icon}
        </div>
      )}
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1.5 max-w-md text-sm leading-6 text-ink-mute">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const metricValue = tv({
  base: 'num text-[1.65rem] font-semibold tracking-[-0.04em]',
  variants: {
    tone: {
      neutral: 'text-ink',
      signal: 'text-accent',
      amber: 'text-warn',
      danger: 'text-danger',
    },
  },
  defaultVariants: {
    tone: 'neutral',
  },
});

export function Metric({
  label,
  value,
  unit,
  hint,
  tone = 'neutral',
  testId,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: string;
  tone?: 'neutral' | 'signal' | 'amber' | 'danger';
  testId?: string;
}) {
  return (
    <div data-testid={testId} className="rounded-xl border border-line/70 bg-paper/55 px-4 py-4">
      <p className="eyebrow">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1.5">
        <span className={metricValue({ tone })}>{value}</span>
        {unit && <span className="text-xs font-medium text-ink-mute">{unit}</span>}
      </p>
      {hint && <p className="mt-1.5 text-xs leading-5 text-ink-faint">{hint}</p>}
    </div>
  );
}
