import type { CalibrationResult } from '@/domain/calibration';
import { computeExtrinsicPose, boardTiltDeg, vectorNorm } from './math';
import type { CapturedImage } from '@/domain/capture';
import type { EngineInfo, CalibrationModel } from '@/domain/engine';
import type { CheckerboardSpec } from '@/domain/target';
import type { RawCalibrationSolution } from '@/domain/engine';
import { evaluateCalibration } from './quality';
import { innerCornerCount } from '@/domain/target';

export interface BuildResultInput {
  id: string;
  name: string;
  createdAt: number;
  engine: EngineInfo;
  target: CheckerboardSpec;
  model: CalibrationModel;
  imageSize: { width: number; height: number };
  raw: RawCalibrationSolution;
  includedImages: CapturedImage[];
  excludedImageIds: string[];
  allImageIds: string[];
  referenceViewId: string | null;
}

export function buildCalibrationResult(input: BuildResultInput): CalibrationResult {
  const { raw, includedImages, model, target, imageSize, engine } = input;
  const views = includedImages.map((image, index) => {
    const rvec = raw.rvecs[index] ?? [0, 0, 0];
    const tvec = raw.tvecs[index] ?? [0, 0, 0];
    const pose = computeExtrinsicPose(rvec, tvec);
    return {
      imageId: image.id,
      cornersUsed: Math.round(image.detection.corners.length / 2),
      rmsErrorPx: raw.perViewErrors[index] ?? 0,
      rvec: [rvec[0] ?? 0, rvec[1] ?? 0, rvec[2] ?? 0] as [number, number, number],
      tvec: [tvec[0] ?? 0, tvec[1] ?? 0, tvec[2] ?? 0] as [number, number, number],
      rotation: pose.boardInCamera.rotation,
      cameraCenter: pose.cameraInBoard.center,
      distanceMm: vectorNorm(tvec),
      tiltDeg: boardTiltDeg(rvec),
    };
  });

  const sortedErrors = views.map((v) => v.rmsErrorPx).sort((a, b) => a - b);
  const medianViewError =
    sortedErrors.length === 0
      ? 0
      : sortedErrors.length % 2 === 1
        ? sortedErrors[Math.floor(sortedErrors.length / 2)]!
        : (sortedErrors[sortedErrors.length / 2 - 1]! + sortedErrors[sortedErrors.length / 2]!) / 2;

  const fx = raw.cameraMatrix[0] ?? 0;
  const fy = raw.cameraMatrix[4] ?? 0;
  const cx = raw.cameraMatrix[2] ?? 0;
  const cy = raw.cameraMatrix[5] ?? 0;

  const warnings = evaluateCalibration({
    views,
    excludedCount: input.excludedImageIds.length,
    imageSize,
    rms: raw.rmsReprojectionError,
    medianViewError,
    fx,
    fy,
    cx,
    cy,
    model,
    engine,
  });

  return {
    id: input.id,
    schemaVersion: 1,
    name: input.name,
    createdAt: input.createdAt,
    engine,
    target,
    model,
    imageSize,
    cameraMatrix: raw.cameraMatrix,
    distortionCoefficients: raw.distortionCoefficients,
    distortionModel: model,
    cameraMatrixRows: [
      [raw.cameraMatrix[0] ?? 0, raw.cameraMatrix[1] ?? 0, raw.cameraMatrix[2] ?? 0],
      [raw.cameraMatrix[3] ?? 0, raw.cameraMatrix[4] ?? 0, raw.cameraMatrix[5] ?? 0],
      [raw.cameraMatrix[6] ?? 0, raw.cameraMatrix[7] ?? 0, raw.cameraMatrix[8] ?? 0],
    ],
    rmsReprojectionError: raw.rmsReprojectionError,
    stdDeviationsIntrinsics: raw.stdDeviationsIntrinsics,
    stdDeviationsExtrinsics: raw.stdDeviationsExtrinsics,
    views,
    excludedImageIds: input.excludedImageIds,
    allImageIds: input.allImageIds,
    referenceViewId: input.referenceViewId,
    flags: raw.flags,
    quality: {
      viewsIncluded: views.length,
      viewsExcluded: input.excludedImageIds.length,
      totalCorners: views.length * innerCornerCount(target) || views.reduce((n, v) => n + v.cornersUsed, 0),
      warnings,
    },
  };
}
