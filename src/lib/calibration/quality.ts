import type {
  CalibrationQualityWarning,
  CalibrationViewResult,
} from '@/features/calibrate/calibration';
import type { EngineInfo, ImageMetrics } from '@/features/engine';

export interface QualityInput {
  views: CalibrationViewResult[];
  excludedCount: number;
  imageSize: { width: number; height: number };
  rms: number;
  medianViewError: number;
  fx: number;
  fy: number;
  cx: number;
  cy: number;
  model: 'standard' | 'rational';
  engine: EngineInfo;
}

export interface CalibrationWarningDraft {
  code: string;
  severity: 'info' | 'warning' | 'error';
  title: string;
  detail: string;
}

export function evaluateCalibration(input: QualityInput): CalibrationQualityWarning[] {
  const warnings: CalibrationWarningDraft[] = [];
  const { views, imageSize, rms, fx, fy, cx, cy, medianViewError, model } = input;

  if (views.length < 8) {
    warnings.push({
      code: 'few-views',
      severity: 'error',
      title: `Only ${views.length} views solved`,
      detail: 'Add more views in different poses. 15–20 well-spread views give a much more reliable result.',
    });
  } else if (views.length < 12) {
    warnings.push({
      code: 'light-coverage',
      severity: 'warning',
      title: `${views.length} views is on the light side`,
      detail: 'Aim for 15–20 accepted views covering the centre, edges and corners of the frame.',
    });
  }

  if (rms > 1) {
    warnings.push({
      code: 'high-rms',
      severity: rms > 2 ? 'error' : 'warning',
      title: `Reprojection error is ${rms.toFixed(2)} px`,
      detail: 'A good fit is around 1 px or less. Check the worst views, motion blur and whether the board stayed flat.',
    });
  } else if (rms > 0.5) {
    warnings.push({
      code: 'moderate-rms',
      severity: 'info',
      title: `Reprojection error is ${rms.toFixed(2)} px`,
      detail: 'Acceptable. Inspect the per-view errors and compare straight lines before relying on the result.',
    });
  }

  if (medianViewError > 0) {
    const outliers = views.filter((view) => view.rmsErrorPx > outlierThreshold(medianViewError, rms));
    if (outliers.length > 0) {
      warnings.push({
        code: 'outlier-views',
        severity: 'warning',
        title: `${outliers.length} view${outliers.length === 1 ? '' : 's'} stand out from the rest`,
        detail: 'Review the per-view errors below. Excluding a bad photo and solving again can materially improve the result.',
      });
    }
  }

  const focalRatio = Math.max(fx, fy) / Math.max(1, Math.min(fx, fy));
  if (!Number.isFinite(fx) || !Number.isFinite(fy) || fx <= 0 || fy <= 0) {
    warnings.push({
      code: 'invalid-focal',
      severity: 'error',
      title: 'Focal lengths are not physical',
      detail: 'The solver could not find a usable camera matrix. Check board geometry (inner corners, not squares) and use more varied views.',
    });
  } else if (focalRatio > 1.25) {
    warnings.push({
      code: 'focal-asymmetry',
      severity: 'warning',
      title: 'fx and fy differ noticeably',
      detail: 'Check that the board geometry uses inner corners in the right orientation. Strongly non-square pixels are uncommon.',
    });
  }

  const cxOffset = Math.abs(cx - (imageSize.width - 1) / 2) / imageSize.width;
  const cyOffset = Math.abs(cy - (imageSize.height - 1) / 2) / imageSize.height;
  if (cxOffset > 0.2 || cyOffset > 0.2) {
    warnings.push({
      code: 'principal-point-far',
      severity: 'warning',
      title: 'Principal point is far from the image centre',
      detail: 'This can happen with cropped or stabilised video, but often signals weak or poorly distributed views.',
    });
  }

  if (model === 'rational' && views.length < 15) {
    warnings.push({
      code: 'rational-overfit',
      severity: 'warning',
      title: 'Rational model with limited views',
      detail: 'The 8-coefficient model has more freedom to overfit. Prefer the standard model unless rational clearly improves edge straightness.',
    });
  }

  if (views.length > 0) {
    const meanTilt = views.reduce((sum, view) => sum + view.tiltDeg, 0) / views.length;
    if (meanTilt < 8) {
      warnings.push({
        code: 'little-tilt',
        severity: 'warning',
        title: 'Views are mostly frontal',
        detail: 'Tilt the board towards and away from the camera in different directions. Frontal-only sets make focal length and distortion harder to separate.',
      });
    }
  }

  return warnings;
}

export function outlierThreshold(medianViewError: number, rms: number): number {
  return Math.max(medianViewError * 2.5, medianViewError + 0.75, rms * 2, 1);
}

export function suggestedOutliers(views: CalibrationViewResult[], rms: number): string[] {
  const med = [...views].sort((a, b) => a.rmsErrorPx - b.rmsErrorPx)[
    Math.floor(views.length / 2)
  ]?.rmsErrorPx ?? 0;
  const threshold = outlierThreshold(med, rms);
  return views.filter((v) => v.rmsErrorPx > threshold).map((v) => v.imageId);
}

export function assessImageMetrics(metrics: ImageMetrics | undefined): string[] {
  if (!metrics) return [];
  const issues: string[] = [];
  if (metrics.meanLuma < 35) issues.push('Image looks dark — add more light on the board.');
  if (metrics.meanLuma > 225) issues.push('Image looks over-exposed — reduce light or exposure.');
  if (metrics.highlightFraction > 0.08) issues.push('Highlights are clipping; avoid glare on the sheet.');
  if (metrics.shadowFraction > 0.2) issues.push('Large dark areas may hide corners.');
  if (metrics.sharpness < 45) issues.push('Image looks soft — hold still and refocus.');
  return issues;
}
