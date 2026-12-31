import { describe, expect, test } from '@rstest/core';
import {
  assessImageMetrics,
  evaluateCalibration,
  outlierThreshold,
  suggestedOutliers,
  type QualityInput,
} from '@/lib/calibration/quality';
import { makeView } from './helpers';

const ENGINE = { opencvVersion: '4.13.0', variant: 'single' as const, buildId: 'x', loadedAt: 1 };

function input(overrides: Partial<QualityInput> = {}): QualityInput {
  const views = Array.from({ length: 16 }, (_, index) =>
    makeView(`v${index}`, { rmsErrorPx: 0.2 + index * 0.01, tiltDeg: 20 }),
  );
  return {
    views,
    excludedCount: 0,
    imageSize: { width: 1280, height: 960 },
    rms: 0.3,
    medianViewError: 0.27,
    fx: 1000,
    fy: 1000,
    cx: 640,
    cy: 480,
    model: 'standard',
    engine: ENGINE,
    ...overrides,
  };
}

describe('calibration quality warnings', () => {
  test('a clean, well-spread solve produces no warnings', () => {
    expect(evaluateCalibration(input())).toEqual([]);
  });

  test('flags too few views as an error and 8-11 views as a warning', () => {
    const five = Array.from({ length: 5 }, (_, index) => makeView(`v${index}`, { tiltDeg: 20 }));
    expect(evaluateCalibration(input({ views: five })).some((w) => w.code === 'few-views' && w.severity === 'error')).toBe(true);
    const ten = Array.from({ length: 10 }, (_, index) => makeView(`v${index}`, { tiltDeg: 20 }));
    expect(evaluateCalibration(input({ views: ten })).some((w) => w.code === 'light-coverage' && w.severity === 'warning')).toBe(true);
  });

  test('flags high RMS and outlier views', () => {
    const views = input().views.map((view, index) => (index === 4 ? { ...view, rmsErrorPx: 4.2 } : view));
    const warnings = evaluateCalibration(input({ views, rms: 1.4, medianViewError: 0.27 }));
    expect(warnings.some((w) => w.code === 'high-rms' && w.severity === 'warning')).toBe(true);
    expect(warnings.some((w) => w.code === 'outlier-views')).toBe(true);
    expect(suggestedOutliers(views, 1.4)).toEqual(['v4']);
    expect(outlierThreshold(0.27, 1.4)).toBeGreaterThan(1);
  });

  test('flags non-physical focal lengths, asymmetry and off-centre principal point', () => {
    expect(evaluateCalibration(input({ fx: 0 })).some((w) => w.code === 'invalid-focal' && w.severity === 'error')).toBe(true);
    expect(evaluateCalibration(input({ fy: 600, fx: 1000 })).some((w) => w.code === 'focal-asymmetry')).toBe(true);
    expect(evaluateCalibration(input({ cx: 1100 })).some((w) => w.code === 'principal-point-far')).toBe(true);
  });

  test('rational model warns with fewer than 15 views', () => {
    const views = Array.from({ length: 12 }, (_, index) => makeView(`v${index}`, { tiltDeg: 20 }));
    const warnings = evaluateCalibration(input({ views, model: 'rational' }));
    expect(warnings.some((w) => w.code === 'rational-overfit')).toBe(true);
  });

  test('flags frontal-only sets and moderate RMS', () => {
    const views = Array.from({ length: 14 }, (_, index) => makeView(`v${index}`, { tiltDeg: 3 }));
    const warnings = evaluateCalibration(input({ views, rms: 0.7 }));
    expect(warnings.some((w) => w.code === 'little-tilt')).toBe(true);
    expect(warnings.some((w) => w.code === 'moderate-rms' && w.severity === 'info')).toBe(true);
  });

  test('image metric guidance reacts to dark, blurry and clipped images', () => {
    expect(assessImageMetrics(undefined)).toEqual([]);
    expect(assessImageMetrics({ meanLuma: 120, sharpness: 300, highlightFraction: 0, shadowFraction: 0 })).toEqual([]);
    const issues = assessImageMetrics({ meanLuma: 20, sharpness: 10, highlightFraction: 0.2, shadowFraction: 0.5 });
    expect(issues.length).toBe(4);
  });
});
