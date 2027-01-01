import type { CapturedImage } from '@/features/capture/capture';
import type { CalibrationModel } from '@/features/engine';
import type { TargetSpec } from '@/features/targets/target';

/** FNV-1a over the inputs that determine a calibration fit. */
export function computeSolveFingerprint(
  target: TargetSpec,
  model: CalibrationModel,
  includedImages: readonly CapturedImage[],
): string {
  const payload = JSON.stringify({
    target,
    model,
    views: includedImages.map((image) => ({
      id: image.id,
      workingWidth: image.workingWidth,
      workingHeight: image.workingHeight,
      corners: image.detection.corners,
    })),
  });
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(16).padStart(8, '0')}-${payload.length.toString(16)}`;
}
