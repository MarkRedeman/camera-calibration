import type { CalibrationResult } from '@/features/calibrate/calibration';

export function calibrationJson(result: CalibrationResult): string {
  return `${JSON.stringify(result, null, 2)}\n`;
}

export function calibrationFileName(resultName: string, suffix: string): string {
  const slug =
    resultName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'calibration';
  return `${slug}-${suffix}`;
}
