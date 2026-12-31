import { useEffect, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { ChevronDown, Minus, Plus } from 'lucide-react';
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
        <label htmlFor={htmlFor} className="text-[0.82rem] font-medium text-mist-200">
          {label}
        </label>
        {optional && <span className="text-[0.68rem] uppercase tracking-[0.12em] text-mist-500">Optional</span>}
      </div>
      {children}
      {error ? (
        <p className="text-xs leading-5 text-danger-400">{error}</p>
      ) : hint ? (
        <p className="text-xs leading-5 text-mist-500">{hint}</p>
      ) : null}
    </div>
  );
}

const inputBase =
  'h-10 w-full rounded-xl border border-white/10 bg-black/25 px-3 text-sm text-mist-100 placeholder:text-mist-500 transition-colors hover:border-white/18 focus:border-signal-400/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-signal-400/30 disabled:opacity-50';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label?: string;
  hint?: ReactNode;
  error?: string;
  onValueChange?: (value: string) => void;
}

export function TextField({ label, hint, error, id, className, onValueChange, optional, ...rest }: TextFieldProps & { optional?: boolean }) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const input = (
    <input
      id={inputId}
      className={cn(inputBase, error && 'border-danger-400/60', className)}
      onChange={(event) => onValueChange?.(event.target.value)}
      {...rest}
    />
  );
  if (!label) return input;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={inputId} optional={optional}>
      {input}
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
  const [text, setText] = useState(String(value));

  useEffect(() => {
    setText(String(value));
  }, [value]);

  const commit = (raw: string) => {
    setText(raw);
    if (raw.trim() === '') return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    let next = parsed;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    onChange(next);
  };

  const nudge = (direction: 1 | -1) => {
    let next = value + direction * step;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    onChange(Number(next.toFixed(6)));
  };

  const input = (
    <div
      className={cn(
        'flex h-10 items-center rounded-xl border border-white/10 bg-black/25 transition-colors focus-within:border-signal-400/70 focus-within:ring-2 focus-within:ring-signal-400/25 hover:border-white/18',
        error && 'border-danger-400/60',
        disabled && 'opacity-50',
        className,
      )}
    >
      {steppers && (
        <button
          type="button"
          aria-label={label ? `Decrease ${label}` : 'Decrease value'}
          onClick={() => nudge(-1)}
          disabled={disabled || (min !== undefined && value <= min)}
          className="grid h-full w-9 shrink-0 place-items-center text-mist-400 transition-colors hover:bg-white/[0.05] hover:text-mist-100 disabled:opacity-30"
        >
          <Minus className="size-3.5" aria-hidden />
        </button>
      )}
      <input
        id={inputId}
        type="number"
        inputMode="decimal"
        value={text}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(event) => commit(event.target.value)}
        onBlur={() => {
          if (text.trim() === '' || !Number.isFinite(Number(text))) setText(String(value));
        }}
        className="num h-full min-w-0 flex-1 bg-transparent px-2 text-center text-sm font-medium text-mist-100 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      {suffix && <span className="pr-1 text-xs font-medium text-mist-400">{suffix}</span>}
      {steppers && (
        <button
          type="button"
          aria-label={label ? `Increase ${label}` : 'Increase value'}
          onClick={() => nudge(1)}
          disabled={disabled || (max !== undefined && value >= max)}
          className="grid h-full w-9 shrink-0 place-items-center text-mist-400 transition-colors hover:bg-white/[0.05] hover:text-mist-100 disabled:opacity-30"
        >
          <Plus className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  );

  if (!label) return input;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={inputId} optional={optional}>
      {input}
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

export function SelectField({ label, hint, error, id, className, onValueChange, optional, children, ...rest }: SelectFieldProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const select = (
    <div className="relative">
      <select
        id={selectId}
        className={cn(
          inputBase,
          'appearance-none pr-9 [&>option]:bg-ink-850 [&>option]:text-mist-100',
          error && 'border-danger-400/60',
          className,
        )}
        onChange={(event) => onValueChange?.(event.target.value)}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-mist-400" aria-hidden />
    </div>
  );
  if (!label) return select;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={selectId} optional={optional}>
      {select}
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
        <label htmlFor={id} className="text-[0.82rem] font-medium text-mist-200">
          {label}
        </label>
        <span className="num text-xs font-medium text-signal-300">{format ? format(value) : value.toFixed(2)}</span>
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
        className="range-signal w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
        style={{ '--range-progress': `${Math.max(0, Math.min(100, progress))}%` } as React.CSSProperties}
      />
      {hint && <p className="text-xs leading-5 text-mist-500">{hint}</p>}
    </div>
  );
}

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
    <label className={cn('flex cursor-pointer items-start gap-2.5', disabled && 'cursor-not-allowed opacity-50')}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 cursor-pointer accent-signal-400"
      />
      <span>
        <span className="block text-sm font-medium text-mist-200">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-5 text-mist-500">{hint}</span>}
      </span>
    </label>
  );
}
