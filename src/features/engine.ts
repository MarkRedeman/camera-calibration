import type { CharucoSpec, TargetSpec } from './targets/target';

export type EngineVariant = 'single' | 'threaded';

export interface EngineInfo {
  opencvVersion: string;
  variant: EngineVariant;
  buildId: string;
  loadedAt: number;
  hardwareConcurrency?: number;
}

export interface ImageMetrics {
  /** Mean luminance from 0 to 255. */
  meanLuma: number;
  /** Variance of the Laplacian: higher is sharper. */
  sharpness: number;
  /** Fraction of pixels at or above 250 luminance. */
  highlightFraction: number;
  /** Fraction of pixels at or below 5 luminance. */
  shadowFraction: number;
}

export interface DetectBoardRequest {
  target: TargetSpec;
  analyze: boolean;
}

export interface DetectBoardResult {
  found: boolean;
  /** x, y pairs in working-image pixels. Row-major for checkerboards; point order matches ids for ChArUco. */
  corners: Float32Array;
  /** ChArUco corner identifiers, one per detected point. Absent for checkerboards. */
  ids?: Int32Array;
  metrics?: ImageMetrics;
}

export type CalibrationModel = 'standard' | 'rational';

export interface CalibrationRequest {
  target: TargetSpec;
  imageSize: { width: number; height: number };
  model: CalibrationModel;
  views: Array<{ imageId: string; corners: Float32Array; ids?: Int32Array }>;
}

export interface RawCalibrationSolution {
  rmsReprojectionError: number;
  cameraMatrix: number[];
  distortionCoefficients: number[];
  rvecs: number[][];
  tvecs: number[][];
  perViewErrors: number[];
  stdDeviationsIntrinsics: number[];
  stdDeviationsExtrinsics: number[];
  flags: number;
}

export interface UndistortSettings {
  cameraMatrix: number[];
  distortionCoefficients: number[];
  alpha: number;
  crop: boolean;
}

export interface UndistortOutputInfo {
  newCameraMatrix: number[];
  roi: { x: number; y: number; width: number; height: number };
  sourceWidth: number;
  sourceHeight: number;
  outputWidth: number;
  outputHeight: number;
}

export interface RectifierInfo extends UndistortOutputInfo {
  sessionId: string;
}

export interface CharucoPattern {
  /** Sampling resolution per chessboard square (32 cells). */
  cellsPerSquare: number;
  columns: number;
  rows: number;
  /** Row-major bitmap, 1 = dark/raised cell, 0 = light substrate. */
  data: Uint8Array;
}

export interface RenderCharucoRequest {
  target: CharucoSpec;
  /** Rendered image resolution per chessboard square, in pixels (multiple of 32 recommended). */
  pixelsPerSquare: number;
}

export interface RenderedCharucoSheet {
  blob: Blob;
  width: number;
  height: number;
  pattern: CharucoPattern;
}

export interface InitEngineOptions {
  engineBaseUrl: string;
  preferThreaded: boolean;
}

/** Comlink-exposed worker API. */
export interface VisionWorkerApi {
  init(options: InitEngineOptions): Promise<EngineInfo>;
  detectBoard(image: ImageBitmap, request: DetectBoardRequest): Promise<DetectBoardResult>;
  renderCharucoSheet(request: RenderCharucoRequest): Promise<RenderedCharucoSheet>;
  calibrate(request: CalibrationRequest): Promise<RawCalibrationSolution>;
  undistortStill(image: ImageBitmap, settings: UndistortSettings): Promise<{ image: ImageBitmap; info: UndistortOutputInfo }>;
  createRectifier(settings: UndistortSettings & { width: number; height: number }): Promise<RectifierInfo>;
  remapFrame(sessionId: string, image: ImageBitmap): Promise<ImageBitmap>;
  disposeRectifier(sessionId: string): Promise<void>;
}
