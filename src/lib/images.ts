import { ASPECT_TOLERANCE, WORKING_LONG_EDGE } from '@/domain/capture';
import type { WorkingFrame } from '@/domain/capture';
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

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatMm(value: number): string {
  return `${value.toFixed(1)} mm`;
}

export function formatNumber(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return '—';
  if (value !== 0 && (Math.abs(value) < 10 ** -digits || Math.abs(value) >= 1e6)) {
    return value.toExponential(2);
  }
  return value.toFixed(digits);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
