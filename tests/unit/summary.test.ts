import { describe, expect, test } from '@rstest/core';
import { buildCalibrationResult } from '@/lib/calibration/summary';
import type { RawCalibrationSolution } from '@/features/engine';
import { makeImage } from './helpers';

const RAW: RawCalibrationSolution = {
  rmsReprojectionError: 0.42,
  cameraMatrix: [1000, 0, 640, 0, 1000, 480, 0, 0, 1],
  distortionCoefficients: [-0.2, 0.05, 0.001, -0.001, 0.0],
  rvecs: [
    [0, 0, 0],
    [0, 0.4, 0],
  ],
  tvecs: [
    [0, 0, 500],
    [20, 0, 520],
  ],
  perViewErrors: [0.2, 0.64],
  stdDeviationsIntrinsics: [1, 1, 1, 1],
  stdDeviationsExtrinsics: [],
  flags: 0,
};

describe('buildCalibrationResult', () => {
  test('maps raw solver output into views, poses and quality metadata', () => {
    const images = [makeImage({ id: 'a', name: 'A' }), makeImage({ id: 'b', name: 'B' })];
    const result = buildCalibrationResult({
      id: 'cal-1',
      name: 'Desk camera',
      createdAt: 123,
      engine: { opencvVersion: '4.13.0', variant: 'threaded', buildId: 'x', loadedAt: 1 },
      target: { kind: 'checkerboard', innerCols: 8, innerRows: 5, squareSizeMm: 20 },
      model: 'standard',
      imageSize: { width: 1280, height: 960 },
      raw: RAW,
      includedImages: images,
      excludedImageIds: ['c'],
      allImageIds: ['a', 'b', 'c'],
      referenceViewId: 'b',
    });

    expect(result.id).toBe('cal-1');
    expect(result.cameraMatrixRows[0]).toEqual([1000, 0, 640]);
    expect(result.views).toHaveLength(2);
    expect(result.views[0]).toMatchObject({ imageId: 'a', rmsErrorPx: 0.2, distanceMm: 500 });
    expect(result.views[0]?.cameraCenter[2]).toBeCloseTo(-500, 6);
    expect(result.views[1]?.distanceMm).toBeCloseTo(Math.hypot(20, 0, 520), 6);
    expect(result.views[1]?.tiltDeg).toBeCloseTo((0.4 * 180) / Math.PI, 5);
    expect(result.views[1]?.cornersUsed).toBe(4);
    expect(result.referenceViewId).toBe('b');
    expect(result.quality.viewsIncluded).toBe(2);
    expect(result.quality.viewsExcluded).toBe(1);
    expect(result.quality.warnings.some((warning) => warning.code === 'few-views')).toBe(true);
    expect(result.engine.variant).toBe('threaded');
  });

  test('rational model keeps eight distortion coefficients and warns on overfit risk', () => {
    const images = Array.from({ length: 10 }, (_, index) => makeImage({ id: `i${index}`, name: `View ${index}` }));
    const raw: RawCalibrationSolution = {
      ...RAW,
      distortionCoefficients: [-0.2, 0.05, 0.001, -0.001, 0.0, 0.01, -0.002, 0.0001],
      rvecs: images.map(() => [0, 0, 0]),
      tvecs: images.map(() => [0, 0, 500]),
      perViewErrors: images.map(() => 0.25),
    };
    const result = buildCalibrationResult({
      id: 'cal-r',
      name: 'Wide',
      createdAt: 1,
      engine: { opencvVersion: '4.13.0', variant: 'single', buildId: 'x', loadedAt: 1 },
      target: { kind: 'checkerboard', innerCols: 8, innerRows: 5, squareSizeMm: 20 },
      model: 'rational',
      imageSize: { width: 1600, height: 1200 },
      raw,
      includedImages: images,
      excludedImageIds: [],
      allImageIds: images.map((image) => image.id),
      referenceViewId: null,
    });
    expect(result.distortionModel).toBe('rational');
    expect(result.distortionCoefficients).toHaveLength(8);
    expect(result.quality.warnings.some((warning) => warning.code === 'rational-overfit')).toBe(true);
    expect(result.quality.warnings.some((warning) => warning.code === 'light-coverage')).toBe(true);
  });
});
