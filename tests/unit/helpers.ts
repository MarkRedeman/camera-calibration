import type { CapturedImage } from '@/features/capture/capture';
import type { CalibrationResult, CalibrationViewResult } from '@/features/calibrate/calibration';

export function makeImage(overrides: Partial<CapturedImage> = {}): CapturedImage {
  return {
    id: overrides.id ?? 'img-1',
    name: 'View 1',
    createdAt: 1,
    source: 'upload',
    mimeType: 'image/jpeg',
    blob: new Blob(['x'], { type: 'image/jpeg' }),
    width: 1280,
    height: 960,
    workingWidth: 1280,
    workingHeight: 960,
    scaleX: 1,
    scaleY: 1,
    detection: {
      corners: [100, 100, 200, 100, 100, 200, 200, 200],
      cornerCount: 4,
    },
    ...overrides,
  };
}

export function makeView(
  imageId: string,
  overrides: Partial<CalibrationViewResult> = {},
): CalibrationViewResult {
  return {
    imageId,
    cornersUsed: 40,
    rmsErrorPx: 0.25,
    rvec: [0, 0, 0],
    tvec: [0, 0, 500],
    rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    cameraCenter: [0, 0, -500],
    distanceMm: 500,
    tiltDeg: 15,
    ...overrides,
  };
}

export function makeResult(overrides: Partial<CalibrationResult> = {}): CalibrationResult {
  const views = overrides.views ?? [
    makeView('img-1', { rmsErrorPx: 0.2 }),
    makeView('img-2', { rmsErrorPx: 0.3 }),
    makeView('img-3', { rmsErrorPx: 2.4 }),
  ];
  return {
    id: 'cal-1',
    schemaVersion: 1,
    name: 'Desk camera',
    createdAt: 1000,
    engine: { opencvVersion: '4.13.0', variant: 'single', buildId: '4.13.0-single', loadedAt: 1 },
    target: { kind: 'checkerboard', innerCols: 8, innerRows: 5, squareSizeMm: 20 },
    model: 'standard',
    imageSize: { width: 1280, height: 960 },
    cameraMatrix: [1000, 0, 640, 0, 1000, 480, 0, 0, 1],
    distortionCoefficients: [-0.2, 0.05, 0.001, -0.001, 0],
    distortionModel: 'standard',
    cameraMatrixRows: [
      [1000, 0, 640],
      [0, 1000, 480],
      [0, 0, 1],
    ],
    rmsReprojectionError: 0.8,
    stdDeviationsIntrinsics: [],
    stdDeviationsExtrinsics: [],
    views,
    excludedImageIds: [],
    allImageIds: views.map((view) => view.imageId),
    referenceViewId: null,
    flags: 0,
    quality: {
      viewsIncluded: views.length,
      viewsExcluded: 0,
      totalCorners: views.length * 40,
      warnings: [],
    },
    ...overrides,
  };
}

/** Bilinear corners for a simple planar quad, useful for pose/coverage tests. */
export function quadCorners(
  cols: number,
  rows: number,
  tl: [number, number],
  tr: [number, number],
  bl: [number, number],
  br: [number, number],
): number[] {
  const out: number[] = [];
  for (let row = 0; row < rows; row += 1) {
    const v = row / (rows - 1);
    for (let col = 0; col < cols; col += 1) {
      const u = col / (cols - 1);
      const topX = tl[0] + (tr[0] - tl[0]) * u;
      const topY = tl[1] + (tr[1] - tl[1]) * u;
      const bottomX = bl[0] + (br[0] - bl[0]) * u;
      const bottomY = bl[1] + (br[1] - bl[1]) * u;
      out.push(topX + (bottomX - topX) * v, topY + (bottomY - topY) * v);
    }
  }
  return out;
}
