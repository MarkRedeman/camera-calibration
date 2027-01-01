import type { CalibrationResult } from '@/features/calibrate/calibration';
import { calibrationFileName } from './export';
import { computeExtrinsicPose } from './math';

export type SnippetLanguage = 'python' | 'typescript' | 'cpp';
export type SnippetTask = 'undistort' | 'pose';

export interface SnippetInput {
  result: CalibrationResult;
  alpha: number;
  language: SnippetLanguage;
  task: SnippetTask;
}

const EXTENSIONS: Record<SnippetLanguage, string> = {
  python: 'py',
  typescript: 'ts',
  cpp: 'cpp',
};

const MIME_TYPES: Record<SnippetLanguage, string> = {
  python: 'text/x-python',
  typescript: 'text/typescript',
  cpp: 'text/x-c++src',
};

/**
 * Format a finite number deterministically with up to 15 significant digits,
 * no locale, no exponent and never negative zero.
 */
function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    throw new Error(`Cannot embed non-finite calibration value: ${String(value)}`);
  }
  if (value === 0) return '0';
  const precise = value.toPrecision(15);
  const exponential = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/i.exec(precise);
  if (!exponential) {
    return trimFraction(precise);
  }
  const sign = exponential[1] ?? '';
  const lead = exponential[2] ?? '0';
  const fraction = exponential[3] ?? '';
  const exponent = Number(exponential[4]);
  const digits = `${lead}${fraction}`;
  const decimalIndex = 1 + exponent;
  let expanded: string;
  if (decimalIndex <= 0) {
    expanded = `0.${'0'.repeat(-decimalIndex)}${digits}`;
  } else if (decimalIndex >= digits.length) {
    expanded = `${digits}${'0'.repeat(decimalIndex - digits.length)}`;
  } else {
    expanded = `${digits.slice(0, decimalIndex)}.${digits.slice(decimalIndex)}`;
  }
  return `${sign}${trimFraction(expanded)}`;
}

function trimFraction(text: string): string {
  if (!text.includes('.')) return text;
  return text.replace(/0+$/, '').replace(/\.$/, '');
}

function formatArray(values: readonly number[]): string {
  return `[${values.map(formatNumber).join(', ')}]`;
}

function formatCppValues(values: readonly number[]): string {
  return values.map(formatNumber).join(', ');
}

function clampAlpha(alpha: number): number {
  if (!Number.isFinite(alpha)) {
    throw new Error('Alpha must be a finite number.');
  }
  return Math.min(1, Math.max(0, alpha));
}

function calibrationLabel(name: string): string {
  const cleaned = name.replace(/\s+/g, ' ').trim();
  return cleaned || 'Calibration';
}

function validateCalibration(result: CalibrationResult): {
  isRational: boolean;
  width: number;
  height: number;
} {
  if (result.cameraMatrix.length !== 9) {
    throw new Error(`Calibration camera matrix must have 9 entries (got ${result.cameraMatrix.length}).`);
  }
  if (result.distortionCoefficients.length !== 5 && result.distortionCoefficients.length !== 8) {
    throw new Error(
      `Calibration distortion must have 5 or 8 coefficients (got ${result.distortionCoefficients.length}).`,
    );
  }
  return {
    isRational: result.distortionModel === 'rational' || result.distortionCoefficients.length === 8,
    width: result.imageSize.width,
    height: result.imageSize.height,
  };
}

function rationalComment(language: SnippetLanguage, indent = ''): string {
  const marker = language === 'python' ? '#' : '//';
  const undistort = language === 'python' ? 'cv2.undistort' : language === 'cpp' ? 'cv::undistort' : 'cv.undistort';
  const flag =
    language === 'python'
      ? 'cv2.CALIB_RATIONAL_MODEL'
      : language === 'cpp'
        ? 'cv::CALIB_RATIONAL_MODEL'
        : 'cv.CALIB_RATIONAL_MODEL';
  const calibrate =
    language === 'python'
      ? 'cv2.calibrateCamera'
      : language === 'cpp'
        ? 'cv::calibrateCamera'
        : 'cv.calibrateCamera';
  return `${indent}${marker} Rational model: ${undistort} uses all 8 coefficients as-is; ${flag} is only needed when calling ${calibrate}.`;
}

function pinnedReferenceView(result: CalibrationResult): { index: number; total: number; view: CalibrationResult['views'][number] } {
  if (result.referenceViewId === null) {
    throw new Error('No reference view is pinned. Pin a view before generating a pose snippet.');
  }
  const index = result.views.findIndex((view) => view.imageId === result.referenceViewId);
  if (index < 0) {
    throw new Error('The pinned reference view is not part of this calibration result. Re-pin a view and try again.');
  }
  return { index, total: result.views.length, view: result.views[index]! };
}

export function hasPinnedReference(result: CalibrationResult): boolean {
  return (
    result.referenceViewId !== null &&
    result.views.some((view) => view.imageId === result.referenceViewId)
  );
}

/** Generate a self-contained code example for the given calibration. Throws if task === 'pose' and no reference view is pinned. */
export function calibrationSnippet(input: SnippetInput): string {
  const { result, language, task } = input;
  const { isRational, width, height } = validateCalibration(result);
  const alpha = clampAlpha(input.alpha);
  const label = calibrationLabel(result.name);
  if (task === 'undistort') {
    return undistortSnippet(result, language, label, alpha, width, height, isRational);
  }
  if (task === 'pose') {
    return poseSnippet(result, language, label, alpha, width, height, isRational);
  }
  throw new Error(`Unsupported snippet task: ${String(task)}`);
}

/** File name for download, e.g. "my-board-undistort.py" / "my-board-pose.cpp". */
export function snippetFileName(resultName: string, language: SnippetLanguage, task: SnippetTask): string {
  return calibrationFileName(resultName, `${task}.${EXTENSIONS[language]}`);
}

/** MIME type for downloadText. */
export function snippetMimeType(language: SnippetLanguage): string {
  return MIME_TYPES[language];
}

function undistortSnippet(
  result: CalibrationResult,
  language: SnippetLanguage,
  label: string,
  alpha: number,
  width: number,
  height: number,
  isRational: boolean,
): string {
  const K = result.cameraMatrix;
  const D = result.distortionCoefficients;
  const widthText = formatNumber(width);
  const heightText = formatNumber(height);
  const alphaText = formatNumber(alpha);

  if (language === 'python') {
    const lines = [
      `# Camera Calibration Lab - "${label}"`,
      `# Frame size: ${widthText} x ${heightText} (canonical working frame).`,
      '# Intrinsics and distortion from the calibration JSON (schemaVersion 1).',
      '',
      'import cv2',
      'import numpy as np',
      '',
      `WIDTH, HEIGHT = ${widthText}, ${heightText}`,
      `ALPHA = ${alphaText}  # Compare value, clamped to 0..1.`,
      `K = np.array(${formatArray(K)}, dtype=np.float64).reshape(3, 3)`,
      `D = np.array(${formatArray(D)}, dtype=np.float64)`,
      ...(isRational ? [rationalComment('python')] : []),
      '',
      'def scale_intrinsics(K, from_size, to_size):',
      '    # Scale K between resolutions with the same aspect ratio.',
      "    # Pixel-centre convention: x' = (x + 0.5) * s - 0.5.",
      '    sx = to_size[0] / from_size[0]',
      '    sy = to_size[1] / from_size[1]',
      '    return np.array([',
      '        K[0, 0] * sx, K[0, 1] * sx, (K[0, 2] + 0.5) * sx - 0.5,',
      '        0.0, K[1, 1] * sy, (K[1, 2] + 0.5) * sy - 0.5,',
      '        0.0, 0.0, 1.0,',
      '    ], dtype=np.float64).reshape(3, 3)',
      '',
      '# For a photo with the same aspect ratio at another resolution, e.g. 1920 x 1440:',
      '# K = scale_intrinsics(K, (WIDTH, HEIGHT), (1920, 1440))',
      '# WIDTH, HEIGHT = 1920, 1440',
      '# Use the same camera, zoom and focus that produced the calibration photos.',
      '',
      'newK, _ = cv2.getOptimalNewCameraMatrix(K, D, (WIDTH, HEIGHT), ALPHA, (WIDTH, HEIGHT))',
      "image = cv2.imread('photo.jpg')",
      "if image is None:",
      "    raise FileNotFoundError('Could not read photo.jpg')",
      'undistorted = cv2.undistort(image, K, D, newK)',
      "cv2.imwrite('undistorted.png', undistorted)",
      '',
      '# Compare can crop to the largest fully valid rectangle; this snippet returns',
      '# the full frame, with alpha controlling black borders.',
    ];
    return `${lines.join('\n')}\n`;
  }

  if (language === 'cpp') {
    const lines = [
      `// Camera Calibration Lab - "${label}"`,
      `// Frame size: ${widthText} x ${heightText} (canonical working frame).`,
      '// Intrinsics and distortion from the calibration JSON (schemaVersion 1).',
      '',
      '#include <opencv2/calib3d.hpp>',
      '#include <opencv2/imgcodecs.hpp>',
      '#include <iostream>',
      '',
      '// Scale K between resolutions with the same aspect ratio.',
      "// Pixel-centre convention: x' = (x + 0.5) * s - 0.5.",
      'cv::Mat_<double> scaleIntrinsics(const cv::Mat_<double>& K, cv::Size from, cv::Size to) {',
      '    const double sx = static_cast<double>(to.width) / from.width;',
      '    const double sy = static_cast<double>(to.height) / from.height;',
      '    return (cv::Mat_<double>(3, 3) <<',
      '        K(0, 0) * sx, K(0, 1) * sx, (K(0, 2) + 0.5) * sx - 0.5,',
      '        0.0, K(1, 1) * sy, (K(1, 2) + 0.5) * sy - 0.5,',
      '        0.0, 0.0, 1.0);',
      '}',
      '',
      'int main() {',
      `    int width = ${widthText};`,
      `    int height = ${heightText};`,
      `    const double alpha = ${alphaText};  // Compare value, clamped to 0..1.`,
      `    const cv::Mat_<double> K = (cv::Mat_<double>(3, 3) << ${formatCppValues(K)});`,
      `    const cv::Mat_<double> D = (cv::Mat_<double>(1, ${D.length}) << ${formatCppValues(D)});`,
      ...(isRational ? [rationalComment('cpp', '    ')] : []),
      '    // For a same-aspect photo at another resolution, e.g. 1920 x 1440:',
      '    // cv::Mat_<double> scaledK = scaleIntrinsics(K, cv::Size(width, height), cv::Size(1920, 1440));',
      '    // width = 1920;',
      '    // height = 1440;',
      '    // Use the same camera, zoom and focus that produced the calibration photos.',
      '',
      '    cv::Mat image = cv::imread("photo.jpg");',
      '    if (image.empty()) {',
      '        std::cerr << "Could not read photo.jpg\\n";',
      '        return 1;',
      '    }',
      '    const cv::Size size(width, height);',
      '    cv::Mat newK = cv::getOptimalNewCameraMatrix(K, D, size, alpha, size);',
      '    cv::Mat undistorted;',
      '    cv::undistort(image, undistorted, K, D, newK);',
      '    cv::imwrite("undistorted.png", undistorted);',
      '',
      '    // Compare can crop to the largest fully valid rectangle; this snippet',
      '    // returns the full frame, with alpha controlling black borders.',
      '    return 0;',
      '}',
    ];
    return `${lines.join('\n')}\n`;
  }

  const lines = [
    `// Camera Calibration Lab - "${label}"`,
    `// Frame size: ${widthText} x ${heightText} (canonical working frame).`,
    '// Intrinsics and distortion from the calibration JSON (schemaVersion 1).',
    '//',
    "// The app's OpenCV.js build exposes getOptimalNewCameraMatrix",
    '// (public/opencv/4.13.0/single/opencv.js, classic script exposing global cv);',
    '// some stock OpenCV.js builds may not.',
    'declare const cv: any;',
    '',
    `const WIDTH = ${widthText};`,
    `const HEIGHT = ${heightText};`,
    `const ALPHA = ${alphaText}; // Compare value, clamped to 0..1.`,
    `const K_VALUES = ${formatArray(K)};`,
    `const D_VALUES = ${formatArray(D)};`,
    ...(isRational ? [rationalComment('typescript')] : []),
    '',
    '// Scale K between resolutions with the same aspect ratio.',
    "// Pixel-centre convention: x' = (x + 0.5) * s - 0.5.",
    'function scaleIntrinsics(',
    '  K: number[],',
    '  from: { width: number; height: number },',
    '  to: { width: number; height: number },',
    '): number[] {',
    '  const sx = to.width / from.width;',
    '  const sy = to.height / from.height;',
    '  const fx = K[0]!;',
    '  const skew = K[1]!;',
    '  const cx = K[2]!;',
    '  const fy = K[4]!;',
    '  const cy = K[5]!;',
    '  return [',
    '    fx * sx, skew * sx, (cx + 0.5) * sx - 0.5,',
    '    0, fy * sy, (cy + 0.5) * sy - 0.5,',
    '    0, 0, 1,',
    '  ];',
    '}',
    '',
    '// For a same-aspect photo at another resolution, e.g. 1920 x 1440:',
    '// const scaledK = scaleIntrinsics(K_VALUES, { width: WIDTH, height: HEIGHT }, { width: 1920, height: 1440 });',
    '// Use the same camera, zoom and focus that produced the calibration photos.',
    '',
    'const size = new cv.Size(WIDTH, HEIGHT);',
    'let src: any = null;',
    'let dst: any = null;',
    'let K: any = null;',
    'let D: any = null;',
    'let newK: any = null;',
    'try {',
    '  // cv.imread/cv.imshow accept an <img>/<canvas> element or its id.',
    "  src = cv.imread('photo.jpg');",
    "  if (!src || src.empty()) throw new Error('Could not read photo.jpg');",
    '  dst = new cv.Mat();',
    '  K = cv.matFromArray(3, 3, cv.CV_64F, K_VALUES);',
    `  D = cv.matFromArray(1, ${D.length}, cv.CV_64F, D_VALUES);`,
    '  newK = cv.getOptimalNewCameraMatrix(K, D, size, ALPHA, size);',
    '  cv.undistort(src, dst, K, D, newK);',
    "  cv.imshow('undistorted.png', dst);",
    '} finally {',
    '  dst?.delete();',
    '  src?.delete();',
    '  newK?.delete();',
    '  D?.delete();',
    '  K?.delete();',
    '}',
    '',
    '// Compare can crop to the largest fully valid rectangle; this snippet returns',
    '// the full frame, with alpha controlling black borders.',
  ];
  return `${lines.join('\n')}\n`;
}

function poseSnippet(
  result: CalibrationResult,
  language: SnippetLanguage,
  label: string,
  alpha: number,
  width: number,
  height: number,
  isRational: boolean,
): string {
  const { index, total, view } = pinnedReferenceView(result);
  const pose = computeExtrinsicPose(view.rvec, view.tvec);
  const K = result.cameraMatrix;
  const D = result.distortionCoefficients;
  const R = pose.boardInCamera.rotation;
  const RT = pose.cameraInBoard.rotation;
  const C = pose.cameraInBoard.center;
  const widthText = formatNumber(width);
  const heightText = formatNumber(height);
  const alphaText = formatNumber(alpha);
  const viewText = `view ${index + 1} of ${total}`;

  if (language === 'python') {
    const lines = [
      `# Camera Calibration Lab - "${label}"`,
      `# Frame size: ${widthText} x ${heightText} (canonical working frame).`,
      `# Pinned world frame: sheet plane z = 0 mm as detected in ${viewText}.`,
      '# Board pose (rvec, tvec) maps board -> camera (mm, radians).',
      '# Intrinsics, distortion and pose from the calibration JSON (schemaVersion 1).',
      '',
      'import cv2',
      'import numpy as np',
      '',
      `WIDTH, HEIGHT = ${widthText}, ${heightText}`,
      `ALPHA = ${alphaText}`,
      `K = np.array(${formatArray(K)}, dtype=np.float64).reshape(3, 3)`,
      `D = np.array(${formatArray(D)}, dtype=np.float64)`,
      ...(isRational ? [rationalComment('python')] : []),
      '',
      `# Pinned ${viewText} (rvec, tvec = board pose in camera coordinates).`,
      `rvec = np.array(${formatArray(view.rvec)}, dtype=np.float64).reshape(3, 1)`,
      `tvec = np.array(${formatArray(view.tvec)}, dtype=np.float64).reshape(3, 1)`,
      "# R = Rodrigues(rvec) (board -> camera), R^T (camera orientation in the sheet",
      "# frame) and C = -R^T t (camera centre, mm) match the app's pinned card.",
      `R = np.array(${formatArray(R)}, dtype=np.float64).reshape(3, 3)`,
      `RT = np.array(${formatArray(RT)}, dtype=np.float64).reshape(3, 3)`,
      `C = np.array(${formatArray(C)}, dtype=np.float64)`,
      "print('R (board -> camera):\\n', R)",
      "print('Camera orientation R^T:\\n', RT)",
      "print('Camera centre C (mm):', C)",
      '',
      '# Project [40, 25, 0] mm on the sheet into the original photo, then undistort it.',
      'world_point = np.array([[40.0, 25.0, 0.0]], dtype=np.float64)',
      'original_px, _ = cv2.projectPoints(world_point, rvec, tvec, K, D)',
      'newK, _ = cv2.getOptimalNewCameraMatrix(K, D, (WIDTH, HEIGHT), ALPHA, (WIDTH, HEIGHT))',
      'undistorted_px, _ = cv2.undistortPoints(original_px, K, D, P=newK)',
      "print('Original pixel:', original_px.reshape(2))",
      "print('Undistorted pixel:', undistorted_px.reshape(2))",
    ];
    return `${lines.join('\n')}\n`;
  }

  if (language === 'cpp') {
    const lines = [
      `// Camera Calibration Lab - "${label}"`,
      `// Frame size: ${widthText} x ${heightText} (canonical working frame).`,
      `// Pinned world frame: sheet plane z = 0 mm as detected in ${viewText}.`,
      '// Board pose (rvec, tvec) maps board -> camera (mm, radians).',
      '// Intrinsics, distortion and pose from the calibration JSON (schemaVersion 1).',
      '',
      '#include <opencv2/calib3d.hpp>',
      '#include <iostream>',
      '#include <vector>',
      '',
      'int main() {',
      `    const int width = ${widthText};`,
      `    const int height = ${heightText};`,
      `    const double alpha = ${alphaText};`,
      `    const cv::Mat_<double> K = (cv::Mat_<double>(3, 3) << ${formatCppValues(K)});`,
      `    const cv::Mat_<double> D = (cv::Mat_<double>(1, ${D.length}) << ${formatCppValues(D)});`,
      ...(isRational ? [rationalComment('cpp', '    ')] : []),
      '',
      `    // Pinned ${viewText} (rvec, tvec = board pose in camera coordinates).`,
      `    const cv::Mat rvec = (cv::Mat_<double>(3, 1) << ${formatCppValues(view.rvec)});`,
      `    const cv::Mat tvec = (cv::Mat_<double>(3, 1) << ${formatCppValues(view.tvec)});`,
      '    // R = Rodrigues(rvec) (board -> camera), R^T (camera orientation in the',
      "    // sheet frame) and C = -R^T t (camera centre, mm) match the app's pinned card.",
      `    const cv::Mat R = (cv::Mat_<double>(3, 3) << ${formatCppValues(R)});`,
      `    const cv::Mat RT = (cv::Mat_<double>(3, 3) << ${formatCppValues(RT)});`,
      `    const cv::Mat C = (cv::Mat_<double>(3, 1) << ${formatCppValues(C)});`,
      '    std::cout << "R:\\n" << R << "\\nR^T:\\n" << RT << "\\nC (mm): " << C.t() << "\\n";',
      '',
      '    // Project [40, 25, 0] mm on the sheet into the original photo, then undistort it.',
      '    const std::vector<cv::Point3d> worldPoint = { cv::Point3d(40.0, 25.0, 0.0) };',
      '    std::vector<cv::Point2d> originalPx;',
      '    cv::projectPoints(worldPoint, rvec, tvec, K, D, originalPx);',
      '    const cv::Mat newK = cv::getOptimalNewCameraMatrix(K, D, cv::Size(width, height), alpha, cv::Size(width, height));',
      '    std::vector<cv::Point2d> undistortedPx;',
      '    cv::undistortPoints(originalPx, undistortedPx, K, D, cv::noArray(), newK);',
      '    std::cout << "Original pixel: (" << originalPx[0].x << ", " << originalPx[0].y << ")\\n";',
      '    std::cout << "Undistorted pixel: (" << undistortedPx[0].x << ", " << undistortedPx[0].y << ")\\n";',
      '    return 0;',
      '}',
    ];
    return `${lines.join('\n')}\n`;
  }

  const lines = [
    `// Camera Calibration Lab - "${label}"`,
    `// Frame size: ${widthText} x ${heightText} (canonical working frame). Pinned world frame:`,
    `// sheet plane z = 0 mm as detected in ${viewText}; rvec/tvec map board -> camera (mm, radians).`,
    '// Intrinsics, distortion and pose from the calibration JSON (schemaVersion 1).',
    "// The app's OpenCV.js build exposes getOptimalNewCameraMatrix and projectPoints",
    '// (public/opencv/4.13.0/single/opencv.js, classic script exposing global cv);',
    '// some stock OpenCV.js builds may not.',
    'declare const cv: any;',
    `const WIDTH = ${widthText};`,
    `const HEIGHT = ${heightText};`,
    `const ALPHA = ${alphaText};`,
    `const K_VALUES = ${formatArray(K)};`,
    `const D_VALUES = ${formatArray(D)};`,
    ...(isRational ? [rationalComment('typescript')] : []),
    '',
    `// Pinned ${viewText} (rvec, tvec = board pose in camera coordinates).`,
    `const RVEC = ${formatArray(view.rvec)};`,
    `const TVEC = ${formatArray(view.tvec)};`,
    '// R = Rodrigues(rvec) (board -> camera), R^T (camera orientation in the sheet',
    "// frame) and C = -R^T t (camera centre, mm) match the app's pinned reference card.",
    `const R = ${formatArray(R)};`,
    `const RT = ${formatArray(RT)};`,
    `const C = ${formatArray(C)};`,
    "console.log('R =', R, '\\nR^T =', RT, '\\nC (mm) =', C);",
    '',
    '// Project [40, 25, 0] mm on the sheet into the original photo, then undistort it.',
    'let worldPoint: any, K: any, D: any, rvec: any, tvec: any, originalPx: any, jacobian: any, newK: any, undistortedPx: any, noR: any;',
    'try {',
    '  worldPoint = cv.matFromArray(1, 3, cv.CV_64F, [40.0, 25.0, 0.0]);',
    '  K = cv.matFromArray(3, 3, cv.CV_64F, K_VALUES);',
    `  D = cv.matFromArray(1, ${D.length}, cv.CV_64F, D_VALUES);`,
    '  rvec = cv.matFromArray(3, 1, cv.CV_64F, RVEC);',
    '  tvec = cv.matFromArray(3, 1, cv.CV_64F, TVEC);',
    '  originalPx = new cv.Mat();',
    '  jacobian = new cv.Mat();',
    '  cv.projectPoints(worldPoint, rvec, tvec, K, D, originalPx, jacobian);',
    '  newK = cv.getOptimalNewCameraMatrix(K, D, new cv.Size(WIDTH, HEIGHT), ALPHA, new cv.Size(WIDTH, HEIGHT));',
    '  undistortedPx = new cv.Mat();',
    '  noR = new cv.Mat(); // Empty R means no rectification.',
    '  cv.undistortPoints(originalPx, undistortedPx, K, D, noR, newK);',
    "  console.log('Original pixel:', originalPx.data32F[0], originalPx.data32F[1]);",
    "  console.log('Undistorted pixel:', undistortedPx.data32F[0], undistortedPx.data32F[1]);",
    '} finally {',
    '  [worldPoint, rvec, tvec, K, D, originalPx, jacobian, newK, undistortedPx, noR].forEach((mat) => mat?.delete());',
    '}',
  ];
  return `${lines.join('\n')}\n`;
}
