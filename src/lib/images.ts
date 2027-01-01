import { ASPECT_TOLERANCE, WORKING_LONG_EDGE } from '@/features/capture/capture';
import type { WorkingFrame } from '@/features/capture/capture';
import { aspectMatches } from '@/lib/calibration/math';

export function newId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

export async function decodeImageBlob(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    // Older Safari ignores/refuses the options bag. Retry with defaults.
    return createImageBitmap(blob);
  }
}

export function workingFrameForSize(width: number, height: number): WorkingFrame {
  if (width >= height) {
    const targetWidth = Math.min(WORKING_LONG_EDGE, Math.max(1, width));
    return {
      width: targetWidth,
      height: Math.max(1, Math.round((targetWidth * height) / width)),
      aspect: width / height,
    };
  }
  const targetHeight = Math.min(WORKING_LONG_EDGE, Math.max(1, height));
  return {
    width: Math.max(1, Math.round((targetHeight * width) / height)),
    height: targetHeight,
    aspect: width / height,
  };
}

export function frameMatchesBitmap(frame: WorkingFrame, bitmap: { width: number; height: number }): boolean {
  return aspectMatches(frame, bitmap, ASPECT_TOLERANCE);
}

export function resizeBitmapToCanvas(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is not available in this browser.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, sourceWidth, sourceHeight, 0, 0, targetWidth, targetHeight);
  return canvas;
}

export async function makeWorkingBitmap(
  source: CanvasImageSource,
  sourceSize: { width: number; height: number },
  frame: WorkingFrame,
): Promise<ImageBitmap> {
  const canvas = resizeBitmapToCanvas(source, sourceSize.width, sourceSize.height, frame.width, frame.height);
  return createImageBitmap(canvas);
}

export function blobToObjectUrl(blob: Blob): string {
  return URL.createObjectURL(blob);
}

/** Downscale a frame so its longest edge does not exceed the given limit. */
export function fitLongEdge(
  width: number,
  height: number,
  longEdge: number,
): { width: number; height: number } {
  const scale = Math.min(1, longEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
