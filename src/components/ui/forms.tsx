import { useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { ChevronDown, Minus, Plus } from 'lucide-react';
import { tv } from 'tailwind-variants';
import { cn } from '@/lib/cn';

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
  className,
  optional,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
  optional?: boolean;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-xs font-semibold leading-4 text-ink-soft">
          {label}
        </label>
        {optional && <span className="text-[0.7rem] text-ink-faint">Optional</span>}
      </div>
      {children}
      {error ? (
        <p className="text-xs leading-5 text-danger">{error}</p>
      ) : hint ? (
        <p className="text-xs leading-5 text-ink-faint">{hint}</p>
      ) : null}
    </div>
  );
}

const input = tv({
  base: 'h-10 w-full rounded-lg border border-line-soft bg-paper/60 px-3 text-sm text-ink placeholder:text-ink-faint transition-colors hover:border-ink-mute focus:border-accent-bright focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-bright disabled:opacity-50',
  variants: {
    invalid: {
      true: 'border-danger/60',
    },
  },
});

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label?: string;
  hint?: ReactNode;
  error?: string;
  onValueChange?: (value: string) => void;
}

export function TextField({
  label,
  hint,
  error,
  id,
  className,
  onValueChange,
  optional,
  ...rest
}: TextFieldProps & { optional?: boolean }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const control = (
    <input
      id={inputId}
      className={input({ invalid: Boolean(error), class: className })}
      onChange={(event) => onValueChange?.(event.target.value)}
      {...rest}
    />
  );
  if (!label) return control;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={inputId} optional={optional}>
      {control}
    </Field>
  );
}

export interface NumberFieldProps {
  label?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  hint?: ReactNode;
  error?: string;
  id?: string;
  disabled?: boolean;
  optional?: boolean;
  className?: string;
  steppers?: boolean;
}

const numberShell = tv({
  base: 'flex h-10 items-center rounded-lg border border-line-soft bg-paper/60 transition-colors focus-within:border-accent-bright focus-within:ring-2 focus-within:ring-accent-bright hover:border-ink-mute',
  variants: {
    invalid: {
      true: 'border-danger/60',
    },
    disabled: {
      true: 'opacity-50',
    },
  },
});

const stepperButton =
  'grid h-full w-9 shrink-0 place-items-center text-ink-mute transition-colors hover:bg-paper-deep hover:text-ink disabled:opacity-30';

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  hint,
  error,
  id,
  disabled,
  optional,
  className,
  steppers = true,
}: NumberFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [draft, setDraft] = useState<string | null>(null);

  const commit = (raw: string) => {
    setDraft(null);
    if (raw.trim() === '') return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    let next = step === 1 ? Math.round(parsed) : parsed;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    if (next !== value) onChange(next);
  };

  const nudge = (direction: 1 | -1) => {
    let next = value + direction * step;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    onChange(Number(next.toFixed(6)));
  };

  const control = (
    <div className={numberShell({ invalid: Boolean(error), disabled: Boolean(disabled), class: className })}>
      {steppers && (
        <button
          type="button"
          aria-label={label ? `Decrease ${label}` : 'Decrease value'}
          onClick={() => nudge(-1)}
          disabled={disabled || (min !== undefined && value <= min)}
          className={stepperButton}
        >
          <Minus className="size-3.5" aria-hidden />
        </button>
      )}
      <input
        id={inputId}
        type="number"
        inputMode="decimal"
        value={draft ?? String(value)}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={(event) => commit(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape' && draft !== null) {
            event.preventDefault();
            setDraft(null);
          }
        }}
        className="num h-full min-w-0 flex-1 bg-transparent px-2 text-center text-sm font-semibold text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      {suffix && <span className="pr-1 text-xs font-medium text-ink-mute">{suffix}</span>}
      {steppers && (
        <button
          type="button"
          aria-label={label ? `Increase ${label}` : 'Increase value'}
          onClick={() => nudge(1)}
          disabled={disabled || (max !== undefined && value >= max)}
          className={stepperButton}
        >
          <Plus className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  );

  if (!label) return control;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={inputId} optional={optional}>
      {control}
    </Field>
  );
}

export interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> {
  label?: string;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  onValueChange?: (value: string) => void;
  children: ReactNode;
}

export function SelectField({
  label,
  hint,
  error,
  id,
  className,
  onValueChange,
  optional,
  children,
  ...rest
}: SelectFieldProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const control = (
    <div className="relative">
      <select
        id={selectId}
        className={input({
          invalid: Boolean(error),
          class: cn('appearance-none pr-9 [&>option]:bg-surface [&>option]:text-ink', className),
        })}
        onChange={(event) => onValueChange?.(event.target.value)}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-mute"
        aria-hidden
      />
    </div>
  );
  if (!label) return control;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={selectId} optional={optional}>
      {control}
    </Field>
  );
}

export function Slider({
  label,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  onChange,
  format,
  hint,
  disabled,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  const id = useId();
  const progress = ((value - min) / (max - min)) * 100;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-xs font-semibold leading-4 text-ink-soft">
          {label}
        </label>
        <span className="num text-xs font-medium text-accent">{format ? format(value) : value.toFixed(2)}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="range-field w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
        style={{ '--range-progress': `${Math.max(0, Math.min(100, progress))}%` } as React.CSSProperties}
      />
      {hint && <p className="text-xs leading-5 text-ink-faint">{hint}</p>}
    </div>
  );
}

const checkboxLabel = tv({
  base: 'flex cursor-pointer items-start gap-2.5',
  variants: {
    disabled: {
      true: 'cursor-not-allowed opacity-50',
    },
  },
});

export function Checkbox({
  label,
  checked,
  onChange,
  hint,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className={checkboxLabel({ disabled: Boolean(disabled) })}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="check-field mt-0.5"
      />
      <span>
        <span className="block text-sm font-medium text-ink-soft">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-5 text-ink-faint">{hint}</span>}
      </span>
    </label>
  );
}
