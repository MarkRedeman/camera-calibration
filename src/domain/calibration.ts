import type { CalibrationModel, EngineInfo, ImageMetrics } from './engine';
import type { CheckerboardSpec } from './target';

export interface CalibrationQualityWarning {
  code: string;
  severity: 'info' | 'warning' | 'error';
  title: string;
  detail: string;
}

export interface CalibrationViewResult {
  imageId: string;
  cornersUsed: number;
  rmsErrorPx: number;
  rvec: [number, number, number];
  tvec: [number, number, number];
  /** Board pose in camera coordinates, row-major 3 × 3. */
  rotation: number[];
  /** Camera centre expressed in board/world coordinates. */
  cameraCenter: [number, number, number];
  distanceMm: number;
  tiltDeg: number;
}

export interface CalibrationResult {
  id: string;
  schemaVersion: 1;
  name: string;
  createdAt: number;
  engine: EngineInfo;
  target: CheckerboardSpec;
  model: CalibrationModel;
  /** Pixel size of the canonical frame the intrinsics belong to. */
  imageSize: { width: number; height: number };
  /** Row-major 3 × 3 camera matrix. */
  cameraMatrix: number[];
  /** Standard: [k1, k2, p1, p2, k3]. Rational: [k1, k2, p1, p2, k3, k4, k5, k6]. */
  distortionCoefficients: number[];
  distortionModel: 'standard' | 'rational';
  cameraMatrixRows: [[number, number, number], [number, number, number], [number, number, number]];
  rmsReprojectionError: number;
  stdDeviationsIntrinsics: number[];
  stdDeviationsExtrinsics: number[];
  views: CalibrationViewResult[];
  excludedImageIds: string[];
  allImageIds: string[];
  referenceViewId: string | null;
  flags: number;
  quality: {
    viewsIncluded: number;
    viewsExcluded: number;
    totalCorners: number;
    warnings: CalibrationQualityWarning[];
  };
}

export interface SolveSettings {
  model: CalibrationModel;
}

export interface ExtrinsicPose {
  /** Board pose in camera coordinates. */
  boardInCamera: {
    rvec: [number, number, number];
    tvec: [number, number, number];
    rotation: number[];
    translation: [number, number, number];
  };
  /** Camera pose in board coordinates. */
  cameraInBoard: {
    rotation: number[];
    translation: [number, number, number];
    center: [number, number, number];
  };
}

export interface ExposureSummary {
  metrics?: ImageMetrics;
}
