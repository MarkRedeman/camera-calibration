import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  iconAfter?: ReactNode;
}

const buttonBase =
  'inline-flex select-none items-center justify-center gap-2 rounded-xl font-semibold tracking-[-0.01em] transition-[background-color,border-color,color,transform,box-shadow] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-45';

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-signal-400 text-[#04211d] shadow-[0_10px_30px_-14px_rgba(52,214,188,0.9)] hover:bg-signal-300 active:bg-signal-500',
  secondary:
    'border border-white/12 bg-white/[0.04] text-mist-100 hover:border-white/20 hover:bg-white/[0.075]',
  ghost: 'text-mist-300 hover:bg-white/[0.06] hover:text-mist-100',
  danger:
    'border border-danger-400/35 bg-danger-400/10 text-danger-400 hover:bg-danger-400/18 hover:border-danger-400/55',
  quiet: 'border border-transparent bg-ink-800/80 text-mist-200 hover:border-white/10 hover:bg-ink-750',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[0.78rem]',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-5 text-[0.95rem]',
};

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
      className={cn(buttonBase, buttonVariants[variant], buttonSizes[size], className)}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
      {!loading && iconAfter}
    </button>
  );
}

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
}

export function Panel({ className, padded = true, ...rest }: PanelProps) {
  return <div className={cn('panel', padded && 'p-5 sm:p-6', className)} {...rest} />;
}

export type Tone = 'neutral' | 'signal' | 'amber' | 'danger' | 'muted';

const toneClasses: Record<Tone, string> = {
  neutral: 'border-white/12 bg-white/[0.05] text-mist-200',
  signal: 'border-signal-400/30 bg-signal-950/60 text-signal-300',
  amber: 'border-amber-glow/30 bg-amber-glow/10 text-amber-glow',
  danger: 'border-danger-400/30 bg-danger-950/60 text-danger-400',
  muted: 'border-white/8 bg-black/20 text-mist-400',
};

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.1em]',
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusDot({ tone = 'signal', pulse = false }: { tone?: Tone; pulse?: boolean }) {
  const colors: Record<Tone, string> = {
    neutral: 'bg-mist-300',
    signal: 'bg-signal-400',
    amber: 'bg-amber-glow',
    danger: 'bg-danger-400',
    muted: 'bg-mist-500',
  };
  return (
    <span className="relative inline-flex size-2" aria-hidden>
      {pulse && <span className={cn('absolute inline-flex size-full animate-ping rounded-full opacity-50', colors[tone])} />}
      <span className={cn('relative inline-flex size-2 rounded-full', colors[tone])} />
    </span>
  );
}

export interface AlertProps extends HTMLAttributes<HTMLDivElement> {
  tone?: 'info' | 'warning' | 'danger' | 'success';
  title?: string;
  icon?: ReactNode;
  action?: ReactNode;
}

const alertTones = {
  info: 'border-sky-300/20 bg-sky-400/[0.07] text-sky-100',
  warning: 'border-amber-glow/25 bg-amber-glow/[0.07] text-amber-50',
  danger: 'border-danger-400/30 bg-danger-950/50 text-red-50',
  success: 'border-signal-400/25 bg-signal-950/50 text-mist-100',
} as const;

export function Alert({ tone = 'info', title, icon, action, className, children, ...rest }: AlertProps) {
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-2xl border p-3.5 text-sm', alertTones[tone], className)} {...rest}>
      {icon && <span className="mt-0.5 shrink-0 opacity-90">{icon}</span>}
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold leading-5">{title}</p>}
        {children && <div className={cn('leading-5 opacity-85', title && 'mt-0.5')}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn('size-4 animate-spin text-signal-400', className)} aria-hidden />;
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="num inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-white/12 bg-black/25 px-1.5 text-[0.68rem] text-mist-300">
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
      <div className="max-w-2xl">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2 className="mt-1.5 text-balance text-2xl font-semibold tracking-[-0.035em] text-mist-100 sm:text-[1.7rem]">{title}</h2>
        {children && <div className="mt-2 text-sm leading-6 text-mist-400">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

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
    <div className={cn('flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 bg-black/15 px-6 py-10 text-center', className)}>
      {icon && <div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-white/[0.05] text-signal-300">{icon}</div>}
      <p className="font-semibold text-mist-100">{title}</p>
      {children && <div className="mt-1.5 max-w-md text-sm leading-6 text-mist-400">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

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
  const valueColor = {
    neutral: 'text-mist-100',
    signal: 'text-signal-300',
    amber: 'text-amber-glow',
    danger: 'text-danger-400',
  }[tone];
  return (
    <div data-testid={testId} className="rounded-2xl border border-white/8 bg-black/20 px-4 py-3.5">
      <p className="eyebrow">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1.5">
        <span className={cn('num text-2xl font-semibold tracking-[-0.03em]', valueColor)}>{value}</span>
        {unit && <span className="text-xs font-medium text-mist-400">{unit}</span>}
      </p>
      {hint && <p className="mt-1 text-xs leading-5 text-mist-500">{hint}</p>}
    </div>
  );
}
