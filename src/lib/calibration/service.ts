import type { CalibrationResult } from '@/features/calibrate/calibration';
import type { PersistedWorkspace } from '@/features/workspace';
import { currentIncludedImages } from '@/app/workspaceReducer';
import { computeSolveFingerprint } from './fingerprint';
import { buildCalibrationResult } from './summary';
import { newId } from '@/lib/images';
import type { VisionClient } from '@/lib/opencv/client';
import type { EngineInfo } from '@/features/engine';

export interface SolveOutcome {
  result: CalibrationResult;
  fingerprint: string;
}

function finite(values: readonly number[], label: string): void {
  if (values.some((value) => !Number.isFinite(value))) {
    throw new Error(`The solver returned non-finite ${label}. Add more varied views and try again.`);
  }
}

export async function solveWorkspace(
  client: VisionClient,
  workspace: PersistedWorkspace,
  engineInfo?: EngineInfo,
): Promise<SolveOutcome> {
  const included = currentIncludedImages(workspace);
  if (included.length < 4) {
    throw new Error('At least four usable views are needed to calibrate. Aim for 15–20.');
  }
  const frame = workspace.workingFrame;
  if (!frame) throw new Error('The captured images do not have a usable frame size.');
  if (included.some((image) => image.workingWidth !== frame.width || image.workingHeight !== frame.height)) {
    throw new Error('Captured views use different working sizes. Clear the set and capture them again.');
  }

  const info = engineInfo ?? (await client.ensureReady());
  const fingerprint = computeSolveFingerprint(workspace.targetSpec, workspace.model, included);

  const raw = await client.calibrate({
    target: workspace.targetSpec,
    imageSize: { width: frame.width, height: frame.height },
    model: workspace.model,
    views: included.map((image) => ({
      imageId: image.id,
      corners: new Float32Array(image.detection.corners),
      ...(image.detection.ids ? { ids: new Int32Array(image.detection.ids) } : {}),
    })),
  });

  if (!raw || raw.rmsReprojectionError === undefined) {
    throw new Error('The solver did not return a calibration.');
  }
  if (!Number.isFinite(raw.rmsReprojectionError)) {
    throw new Error('The solver could not find a usable fit. Check the target geometry and that the board stayed flat.');
  }
  finite(raw.cameraMatrix, 'intrinsics');
  finite(raw.distortionCoefficients, 'distortion coefficients');
  if (raw.cameraMatrix.length < 9 || raw.distortionCoefficients.length < 4) {
    throw new Error('The solver returned an incomplete camera model.');
  }
  if (raw.rvecs.length !== included.length || raw.tvecs.length !== included.length) {
    throw new Error('The solver returned an unexpected number of poses.');
  }

  const excludedImageIds = workspace.images
    .filter((image) => workspace.excludedIds.includes(image.id))
    .map((image) => image.id);
  const existing = workspace.currentResult;
  const id = existing?.id ?? newId('cal');
  const name = existing?.name ?? `${workspace.targetName || 'Camera'} calibration`;
  const referenceViewId =
    workspace.referenceViewId && included.some((image) => image.id === workspace.referenceViewId)
      ? workspace.referenceViewId
      : null;

  const result = buildCalibrationResult({
    id,
    name,
    createdAt: Date.now(),
    engine: info,
    target: workspace.targetSpec,
    model: workspace.model,
    imageSize: { width: frame.width, height: frame.height },
    raw,
    includedImages: included,
    excludedImageIds,
    allImageIds: workspace.images.map((image) => image.id),
    referenceViewId,
  });

  return { result, fingerprint };
}
