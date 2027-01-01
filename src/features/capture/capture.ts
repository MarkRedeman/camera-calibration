import type { ImageMetrics } from '../engine';

export type ImageSource = 'camera' | 'upload' | 'demo';

export interface CameraInfo {
  deviceId: string;
  label: string;
  width: number;
  height: number;
}

export interface DetectedImage {
  /** x, y pairs in canonical working pixels. */
  corners: number[];
  /** ChArUco corner identifiers (one per corner), absent for checkerboard detections. */
  ids?: number[];
  cornerCount: number;
  metrics?: ImageMetrics;
}

export interface CapturedImage {
  id: string;
  name: string;
  createdAt: number;
  source: ImageSource;
  mimeType: string;
  /** Original image blob, untouched after EXIF orientation. */
  blob: Blob;
  /** Native dimensions of the oriented image. */
  width: number;
  height: number;
  /** Canonical calibration frame size that all views share. */
  workingWidth: number;
  workingHeight: number;
  /** Scale from native pixels to canonical working pixels. */
  scaleX: number;
  scaleY: number;
  detection: DetectedImage;
  camera?: CameraInfo;
}

export interface RejectedImport {
  name: string;
  reason: string;
}

export interface WorkingFrame {
  width: number;
  height: number;
  aspect: number;
}

export const WORKING_LONG_EDGE = 1600;
export const ASPECT_TOLERANCE = 0.01;
