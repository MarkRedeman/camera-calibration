export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatMm(value: number): string {
  return `${value.toFixed(1)} mm`;
}

export interface FormatNumberOptions {
  /** Remove insignificant trailing zeros from fixed-point output. */
  trim?: boolean;
  /** Digits after the decimal point in scientific notation. */
  exponentialDigits?: number;
  /** Values below this magnitude switch to scientific notation. */
  smallThreshold?: number;
}

export function formatNumber(value: number, digits = 3, options: FormatNumberOptions = {}): string {
  if (!Number.isFinite(value)) return '—';
  const {
    trim = false,
    exponentialDigits = 2,
    smallThreshold = 10 ** -digits,
  } = options;
  if (value !== 0 && (Math.abs(value) < smallThreshold || Math.abs(value) >= 1e6)) {
    return value.toExponential(exponentialDigits);
  }
  const fixed = value.toFixed(digits);
  if (!trim || digits === 0) return fixed;
  return fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
}

/** Compact coefficient/measurement formatting used in calibration tables. */
export function formatCompactNumber(value: number, digits = 5): string {
  return formatNumber(value, digits, { trim: true, exponentialDigits: 3, smallThreshold: 1e-4 });
}
