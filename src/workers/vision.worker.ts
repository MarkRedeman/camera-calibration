/* eslint-disable @typescript-eslint/no-explicit-any */
import * as Comlink from 'comlink';
import type {
  CalibrationRequest,
  DetectBoardRequest,
  DetectBoardResult,
  EngineInfo,
  ImageMetrics,
  InitEngineOptions,
  RawCalibrationSolution,
  RectifierInfo,
  UndistortOutputInfo,
  UndistortSettings,
  VisionWorkerApi,
} from '@/domain/engine';

const OPENCV_VERSION = '4.13.0';

const scope = self as unknown as DedicatedWorkerGlobalScope & {
  cv?: Promise<any>;
  Module?: Record<string, unknown>;
};

let cv: any = null;
let info: EngineInfo | null = null;
let rectifierSequence = 0;

class RectifierStore {
  private readonly sessions = new Map<string, { map1: any; map2: any; info: RectifierInfo }>();

  add(map1: any, map2: any, rectifierInfo: RectifierInfo): void {
    this.sessions.set(rectifierInfo.sessionId, { map1, map2, info: rectifierInfo });
  }

  get(sessionId: string): { map1: any; map2: any; info: RectifierInfo } | undefined {
    return this.sessions.get(sessionId);
  }

  remove(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    session.map1.delete();
    session.map2.delete();
    this.sessions.delete(sessionId);
  }

  clear(): void {
    for (const id of [...this.sessions.keys()]) this.remove(id);
  }
}

const rectifiers = new RectifierStore();

async function init(options: InitEngineOptions): Promise<EngineInfo> {
  if (cv && info) return info;

  const variant = options.preferThreaded ? 'threaded' : 'single';
  const base = options.engineBaseUrl.replace(/\/$/, '');
  const variantUrl = `${base}/${variant}/`;
  const jsUrl = new URL(`${variant}/opencv.js`, `${base}/`).href;

  // The OpenCV UMD bundle is a classic script and must not be imported as an
  // ES module. importScripts evaluates it in the worker global scope. Module
  // is read before the bundle calls cv(Module), which lets us steer Emscripten
  // to the versioned .wasm file and the pthread entry point.
  scope.Module = {
    locateFile: (file: string) => new URL(file, variantUrl).href,
    mainScriptUrlOrBlob: jsUrl,
    print: () => {},
    printErr: () => {},
  };
  importScripts(jsUrl);
  const pending = scope.cv;
  if (!pending) throw new Error('OpenCV loaded, but did not expose a module.');
  const module = await pending;
  cv = module;
  info = {
    opencvVersion: OPENCV_VERSION,
    variant,
    buildId: `${OPENCV_VERSION}-${variant}`,
    loadedAt: Date.now(),
    hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined,
  };
  return info;
}

function requireCv(): any {
  if (!cv) throw new Error('The OpenCV engine has not been initialised.');
  return cv;
}

async function bitmapToImageData(bitmap: ImageBitmap): Promise<ImageData> {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('OffscreenCanvas 2D is not available in this browser.');
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, bitmap.width, bitmap.height);
}

function imageDataToBitmap(imageData: ImageData): ImageBitmap {
  const canvas = new OffscreenCanvas(imageData.width, imageData.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('OffscreenCanvas 2D is not available in this browser.');
  context.putImageData(imageData, 0, 0);
  return canvas.transferToImageBitmap();
}

function matToImageData(mat: any): ImageData {
  // Copy out of the WASM heap before any Mat is deleted.
  const pixels = new Uint8ClampedArray(mat.data.length);
  pixels.set(mat.data);
  return new ImageData(pixels, mat.cols, mat.rows);
}

function matToNumbers(mat: any): number[] {
  if (mat.data64F?.length) return Array.from(mat.data64F as Float64Array);
  if (mat.data32F?.length) return Array.from(mat.data32F as Float32Array);
  if (mat.data?.length) return Array.from(mat.data as Uint8Array);
  return [];
}

function computeMetrics(cvModule: any, gray: any): ImageMetrics {
  const data: Uint8Array = gray.data;
  let sum = 0;
  let highlights = 0;
  let shadows = 0;
  for (let i = 0; i < data.length; i += 1) {
    const value = data[i]!;
    sum += value;
    if (value >= 250) highlights += 1;
    if (value <= 5) shadows += 1;
  }
  const lap = new cvModule.Mat();
  let sharpness: number;
  try {
    cvModule.Laplacian(gray, lap, cvModule.CV_32F, 1, 1, 0, cvModule.BORDER_DEFAULT);
    const values: Float32Array = lap.data32F;
    let mean = 0;
    for (let i = 0; i < values.length; i += 1) mean += values[i]!;
    mean /= Math.max(1, values.length);
    let variance = 0;
    for (let i = 0; i < values.length; i += 1) {
      const diff = values[i]! - mean;
      variance += diff * diff;
    }
    sharpness = variance / Math.max(1, values.length);
  } finally {
    lap.delete();
  }
  return {
    meanLuma: sum / Math.max(1, data.length),
    sharpness,
    highlightFraction: highlights / Math.max(1, data.length),
    shadowFraction: shadows / Math.max(1, data.length),
  };
}

async function detectBoard(image: ImageBitmap, request: DetectBoardRequest): Promise<DetectBoardResult> {
  const cvModule = requireCv();
  const imageData = await bitmapToImageData(image);
  image.close();

  let src: any = null;
  let gray: any = null;
  let corners: any = null;
  try {
    src = cvModule.matFromImageData(imageData);
    gray = new cvModule.Mat();
    cvModule.cvtColor(src, gray, cvModule.COLOR_RGBA2GRAY);
    corners = new cvModule.Mat();
    const pattern = new cvModule.Size(request.target.innerCols, request.target.innerRows);
    const flags = cvModule.CALIB_CB_ADAPTIVE_THRESH | cvModule.CALIB_CB_NORMALIZE_IMAGE;
    const found = cvModule.findChessboardCorners(gray, pattern, corners, flags);

    let cornerData = new Float32Array(0);
    if (found) {
      try {
        cvModule.cornerSubPix(
          gray,
          corners,
          new cvModule.Size(11, 11),
          new cvModule.Size(-1, -1),
          new cvModule.TermCriteria(
            cvModule.TermCriteria_COUNT | cvModule.TermCriteria_EPS,
            30,
            0.001,
          ),
        );
      } catch {
        // findChessboardCorners already refines corners on recent OpenCV
        // releases. Keep those if the extra refinement is unavailable.
      }
      cornerData = new Float32Array(corners.data32F);
    }

    return {
      found: Boolean(found) && cornerData.length > 0,
      corners: cornerData,
      metrics: request.analyze ? computeMetrics(cvModule, gray) : undefined,
    };
  } finally {
    corners?.delete();
    gray?.delete();
    src?.delete();
  }
}

async function calibrate(request: CalibrationRequest): Promise<RawCalibrationSolution> {
  const cvModule = requireCv();
  const cols = request.target.innerCols;
  const rows = request.target.innerRows;
  const count = cols * rows;
  const square = request.target.squareSizeMm;
  const flags = request.model === 'rational' ? cvModule.CALIB_RATIONAL_MODEL : 0;

  const objectPoints = new cvModule.Mat(count, 1, cvModule.CV_32FC3);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const index = (row * cols + col) * 3;
      objectPoints.data32F[index] = col * square;
      objectPoints.data32F[index + 1] = row * square;
      objectPoints.data32F[index + 2] = 0;
    }
  }

  const objectVector = new cvModule.MatVector();
  const imageVector = new cvModule.MatVector();
  const cameraMatrix = new cvModule.Mat();
  const distCoeffs = new cvModule.Mat();
  const rvecs = new cvModule.MatVector();
  const tvecs = new cvModule.MatVector();
  const stdIntrinsics = new cvModule.Mat();
  const stdExtrinsics = new cvModule.Mat();
  const perViewErrors = new cvModule.Mat();

  try {
    for (const view of request.views) {
      if (view.corners.length !== count * 2) {
        throw new Error(`A view has ${view.corners.length / 2} corners; expected ${count}.`);
      }
      objectVector.push_back(objectPoints);
      const imagePoints = new cvModule.Mat(count, 1, cvModule.CV_32FC2);
      imagePoints.data32F.set(view.corners);
      imageVector.push_back(imagePoints);
      imagePoints.delete();
    }

    const rms = cvModule.calibrateCameraExtended(
      objectVector,
      imageVector,
      new cvModule.Size(request.imageSize.width, request.imageSize.height),
      cameraMatrix,
      distCoeffs,
      rvecs,
      tvecs,
      stdIntrinsics,
      stdExtrinsics,
      perViewErrors,
      flags,
    );

    const outputRvecs: number[][] = [];
    const outputTvecs: number[][] = [];
    for (let i = 0; i < rvecs.size(); i += 1) {
      const rvec = rvecs.get(i);
      const tvec = tvecs.get(i);
      try {
        outputRvecs.push(matToNumbers(rvec).slice(0, 3));
        outputTvecs.push(matToNumbers(tvec).slice(0, 3));
      } finally {
        rvec.delete();
        tvec.delete();
      }
    }

    return {
      rmsReprojectionError: Number(rms),
      cameraMatrix: matToNumbers(cameraMatrix).slice(0, 9),
      distortionCoefficients: matToNumbers(distCoeffs),
      rvecs: outputRvecs,
      tvecs: outputTvecs,
      perViewErrors: matToNumbers(perViewErrors),
      stdDeviationsIntrinsics: matToNumbers(stdIntrinsics),
      stdDeviationsExtrinsics: matToNumbers(stdExtrinsics),
      flags,
    };
  } finally {
    objectPoints.delete();
    objectVector.delete();
    imageVector.delete();
    cameraMatrix.delete();
    distCoeffs.delete();
    rvecs.delete();
    tvecs.delete();
    stdIntrinsics.delete();
    stdExtrinsics.delete();
    perViewErrors.delete();
  }
}

function buildMaps(
  cvModule: any,
  cameraMatrix: any,
  distortion: any,
  newCameraMatrix: any,
  width: number,
  height: number,
): { map1: any; map2: any } {
  const identity = new cvModule.Mat();
  const map1 = new cvModule.Mat();
  const map2 = new cvModule.Mat();
  try {
    cvModule.initUndistortRectifyMap(
      cameraMatrix,
      distortion,
      identity,
      newCameraMatrix,
      new cvModule.Size(width, height),
      cvModule.CV_32FC1,
      map1,
      map2,
    );
    return { map1, map2 };
  } catch (error) {
    map1.delete();
    map2.delete();
    throw error;
  } finally {
    identity.delete();
  }
}

function validRegionFromMaps(map1: any, map2: any, width: number, height: number): { x: number; y: number; width: number; height: number } {
  const xs: Float32Array = map1.data32F;
  const ys: Float32Array = map2.data32F;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const sx = xs[index]!;
      const sy = ys[index]!;
      if (sx >= 0 && sx <= width - 1 && sy >= 0 && sy <= height - 1) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return { x: 0, y: 0, width, height };
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function cropImageData(imageData: ImageData, roi: { x: number; y: number; width: number; height: number }): ImageData {
  if (roi.x === 0 && roi.y === 0 && roi.width === imageData.width && roi.height === imageData.height) {
    return imageData;
  }
  const canvas = new OffscreenCanvas(roi.width, roi.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('OffscreenCanvas 2D is not available in this browser.');
  const full = new OffscreenCanvas(imageData.width, imageData.height);
  const fullContext = full.getContext('2d');
  if (!fullContext) throw new Error('OffscreenCanvas 2D is not available in this browser.');
  fullContext.putImageData(imageData, 0, 0);
  context.drawImage(full, roi.x, roi.y, roi.width, roi.height, 0, 0, roi.width, roi.height);
  return context.getImageData(0, 0, roi.width, roi.height);
}

function computeUndistortSetup(
  cvModule: any,
  settings: UndistortSettings,
  width: number,
  height: number,
): {
  cameraMatrix: any;
  distortion: any;
  newCameraMatrix: any;
  newCameraMatrixValues: number[];
  roi: { x: number; y: number; width: number; height: number };
  outputWidth: number;
  outputHeight: number;
} {
  const cameraMatrix = cvModule.matFromArray(3, 3, cvModule.CV_64F, settings.cameraMatrix);
  const distortion = cvModule.matFromArray(
    1,
    settings.distortionCoefficients.length,
    cvModule.CV_64F,
    settings.distortionCoefficients,
  );
  const size = new cvModule.Size(width, height);
  const alpha = Math.min(1, Math.max(0, settings.alpha));
  const newCameraMatrix = cvModule.getOptimalNewCameraMatrix(cameraMatrix, distortion, size, alpha, size);
  const newCameraMatrixValues = matToNumbers(newCameraMatrix).slice(0, 9);
  return {
    cameraMatrix,
    distortion,
    newCameraMatrix,
    newCameraMatrixValues,
    roi: { x: 0, y: 0, width, height },
    outputWidth: width,
    outputHeight: height,
  };
}

async function undistortStill(
  image: ImageBitmap,
  settings: UndistortSettings,
): Promise<{ image: ImageBitmap; info: UndistortOutputInfo }> {
  const cvModule = requireCv();
  const imageData = await bitmapToImageData(image);
  const width = image.width;
  const height = image.height;
  image.close();

  const setup = computeUndistortSetup(cvModule, settings, width, height);
  let src: any = null;
  let dst: any = null;
  let maps: { map1: any; map2: any } | null = null;
  try {
    src = cvModule.matFromImageData(imageData);
    dst = new cvModule.Mat();
    // cv::undistort is the exact OpenCV function Python exposes as cv2.undistort.
    cvModule.undistort(src, dst, setup.cameraMatrix, setup.distortion, setup.newCameraMatrix);
    let output = matToImageData(dst);

    const roiComputationMaps = buildMaps(cvModule, setup.cameraMatrix, setup.distortion, setup.newCameraMatrix, width, height);
    maps = roiComputationMaps;
    const roi = validRegionFromMaps(maps.map1, maps.map2, width, height);
    const crop = settings.crop ? roi : { x: 0, y: 0, width, height };
    if (settings.crop) output = cropImageData(output, crop);

    return {
      image: imageDataToBitmap(output),
      info: {
        newCameraMatrix: setup.newCameraMatrixValues,
        roi,
        sourceWidth: width,
        sourceHeight: height,
        outputWidth: crop.width,
        outputHeight: crop.height,
      },
    };
  } finally {
    maps?.map1.delete();
    maps?.map2.delete();
    src?.delete();
    dst?.delete();
    setup.cameraMatrix.delete();
    setup.distortion.delete();
    setup.newCameraMatrix.delete();
  }
}

async function createRectifier(
  settings: UndistortSettings & { width: number; height: number },
): Promise<RectifierInfo> {
  const cvModule = requireCv();
  const width = Math.round(settings.width);
  const height = Math.round(settings.height);
  const setup = computeUndistortSetup(cvModule, settings, width, height);
  let maps: { map1: any; map2: any } | null = null;
  try {
    maps = buildMaps(cvModule, setup.cameraMatrix, setup.distortion, setup.newCameraMatrix, width, height);
    const roi = validRegionFromMaps(maps.map1, maps.map2, width, height);
    const crop = settings.crop ? roi : { x: 0, y: 0, width, height };
    const sessionId = `rect-${++rectifierSequence}`;
    const rectifierInfo: RectifierInfo = {
      sessionId,
      newCameraMatrix: setup.newCameraMatrixValues,
      roi,
      sourceWidth: width,
      sourceHeight: height,
      outputWidth: crop.width,
      outputHeight: crop.height,
    };
    rectifiers.add(maps.map1, maps.map2, rectifierInfo);
    maps = null; // ownership moved into the store
    return rectifierInfo;
  } finally {
    maps?.map1.delete();
    maps?.map2.delete();
    setup.cameraMatrix.delete();
    setup.distortion.delete();
    setup.newCameraMatrix.delete();
  }
}

async function remapFrame(sessionId: string, image: ImageBitmap): Promise<ImageBitmap> {
  const cvModule = requireCv();
  const session = rectifiers.get(sessionId);
  if (!session) throw new Error('This live undistortion session has expired.');
  if (image.width !== session.info.sourceWidth || image.height !== session.info.sourceHeight) {
    throw new Error('Frame size changed. Rebuild the live undistortion session.');
  }
  const imageData = await bitmapToImageData(image);
  image.close();

  let src: any = null;
  let dst: any = null;
  try {
    src = cvModule.matFromImageData(imageData);
    dst = new cvModule.Mat();
    cvModule.remap(src, dst, session.map1, session.map2, cvModule.INTER_LINEAR);
    let output = matToImageData(dst);
    if (session.info.outputWidth !== imageData.width || session.info.outputHeight !== imageData.height) {
      const { roi, outputWidth, outputHeight } = session.info;
      output = cropImageData(output, { x: roi.x, y: roi.y, width: outputWidth, height: outputHeight });
    }
    return imageDataToBitmap(output);
  } finally {
    src?.delete();
    dst?.delete();
  }
}

async function disposeRectifier(sessionId: string): Promise<void> {
  rectifiers.remove(sessionId);
}

const api: VisionWorkerApi = {
  init,
  detectBoard,
  calibrate,
  undistortStill,
  createRectifier,
  remapFrame,
  disposeRectifier,
};

Comlink.expose(api);
