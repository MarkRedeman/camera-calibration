import type { CapturedImage, WorkingFrame } from '@/features/capture/capture';
import type { CameraInfo } from '@/features/capture/capture';
import type { DetectBoardResult } from '@/features/engine';
import type { TargetSpec } from '@/features/targets/target';
import { innerCornerCount, isCheckerboard, MIN_CHARUCO_CORNERS } from '@/features/targets/target';
import type { DetectBoardRequest } from '@/features/engine';
import { decodeImageBlob, makeWorkingBitmap, newId, workingFrameForSize, frameMatchesBitmap } from './images';

export interface EngineDetector {
  detectBoard(image: ImageBitmap, request: DetectBoardRequest): Promise<DetectBoardResult>;
}

export interface ImportCandidate {
  blob: Blob;
  name: string;
  source: 'camera' | 'upload' | 'demo';
  mimeType?: string;
  camera?: CameraInfo;
}

export type ImportOutcome =
  | { ok: true; image: CapturedImage; workingFrame: WorkingFrame }
  | { ok: false; reason: string };

export async function importCalibrationImage(
  candidate: ImportCandidate,
  target: TargetSpec,
  existingFrame: WorkingFrame | null,
  engine: EngineDetector,
): Promise<ImportOutcome> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await decodeImageBlob(candidate.blob);
  } catch {
    return { ok: false, reason: 'This file could not be decoded as an image.' };
  }

  try {
    if (bitmap.width < 320 || bitmap.height < 240) {
      return { ok: false, reason: 'Image is too small to calibrate reliably (minimum 320 × 240).' };
    }

    const native = { width: bitmap.width, height: bitmap.height };
    const frame = existingFrame ?? workingFrameForSize(native.width, native.height);
    if (existingFrame && !frameMatchesBitmap(existingFrame, native)) {
      const have = (existingFrame.width / existingFrame.height).toFixed(3);
      const got = (native.width / native.height).toFixed(3);
      return {
        ok: false,
        reason: `Different aspect ratio (${got} vs ${have}). Use photos from the same camera and orientation.`,
      };
    }

    const working = await makeWorkingBitmap(bitmap, native, frame);
    let detection: DetectBoardResult;
    try {
      detection = await engine.detectBoard(working, { target, analyze: true });
    } catch (error) {
      working.close();
      throw error;
    }

    if (isCheckerboard(target)) {
      const expected = innerCornerCount(target);
      if (!detection.found || detection.corners.length !== expected * 2) {
        return {
          ok: false,
          reason: `No complete ${target.innerCols} × ${target.innerRows} inner-corner grid found. Check the target geometry, lighting and that the whole board is visible.`,
        };
      }
    } else {
      const count = detection.ids?.length ?? 0;
      if (
        !detection.found ||
        !detection.ids ||
        count < MIN_CHARUCO_CORNERS ||
        detection.corners.length !== count * 2
      ) {
        return {
          ok: false,
          reason: `No usable ChArUco corners found (need at least ${MIN_CHARUCO_CORNERS}). Check that AprilTag 36h11 markers are sharp and bright, the marker size matches the target, and more of the board is visible.`,
        };
      }
    }

    const cornerCount = detection.ids?.length ?? innerCornerCount(target);
    const image: CapturedImage = {
      id: newId('img'),
      name: candidate.name,
      createdAt: Date.now(),
      source: candidate.source,
      mimeType: candidate.mimeType ?? candidate.blob.type ?? 'image/jpeg',
      blob: candidate.blob,
      width: native.width,
      height: native.height,
      workingWidth: frame.width,
      workingHeight: frame.height,
      scaleX: frame.width / native.width,
      scaleY: frame.height / native.height,
      detection: {
        corners: Array.from(detection.corners),
        ...(detection.ids ? { ids: Array.from(detection.ids) } : {}),
        cornerCount,
        metrics: detection.metrics,
      },
      camera: candidate.camera ? { ...candidate.camera, width: native.width, height: native.height } : undefined,
    };

    return { ok: true, image, workingFrame: frame };
  } finally {
    bitmap.close();
  }
}

export function fileToCandidate(file: File): ImportCandidate {
  return {
    blob: file,
    name: file.name,
    source: 'upload',
    mimeType: file.type || undefined,
  };
}
