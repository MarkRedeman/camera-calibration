import { describe, expect, test } from '@rstest/core';
import type { CalibrationResult } from '@/features/calibrate/calibration';
import {
  calibrationSnippet,
  hasPinnedReference,
  snippetFileName,
  snippetMimeType,
  type SnippetLanguage,
  type SnippetTask,
} from '@/lib/calibration/snippets';
import { computeExtrinsicPose } from '@/lib/calibration/math';
import { makeResult, makeView } from './helpers';

const LANGUAGES: SnippetLanguage[] = ['python', 'typescript', 'cpp'];
const TASKS: SnippetTask[] = ['undistort', 'pose'];

const TEST_K = [987.654321, 1.2345, 641.5, 0, 982.25, 478.125, 0, 0, 1];
const STANDARD_D = [-0.2345678, 0.0876543, 0.0012345, -0.0023456, 0.000012345];
const RATIONAL_D = [
  -0.2345678,
  0.0876543,
  0.0012345,
  -0.0023456,
  0.000123456,
  0.00000012345,
  -0.0000006789,
  0.000000000123,
];
const PINNED_RVEC: [number, number, number] = [0.1234567, -0.0765432, 0.054321];
const PINNED_TVEC: [number, number, number] = [12.5, -7.25, 432.75];

function makeFixture(overrides: Partial<CalibrationResult> = {}): CalibrationResult {
  const pose = computeExtrinsicPose(PINNED_RVEC, PINNED_TVEC);
  const pinnedView = makeView('img-3', {
    rvec: PINNED_RVEC,
    tvec: PINNED_TVEC,
    rotation: pose.boardInCamera.rotation,
    cameraCenter: pose.cameraInBoard.center,
  });
  const views = [makeView('img-1'), makeView('img-2'), pinnedView];
  const base = makeResult({
    name: 'My Desk Rig',
    imageSize: { width: 1600, height: 1200 },
    cameraMatrix: TEST_K,
    cameraMatrixRows: [
      [TEST_K[0]!, TEST_K[1]!, TEST_K[2]!],
      [TEST_K[3]!, TEST_K[4]!, TEST_K[5]!],
      [TEST_K[6]!, TEST_K[7]!, TEST_K[8]!],
    ],
    distortionCoefficients: STANDARD_D,
    distortionModel: 'standard',
    model: 'standard',
    views,
    allImageIds: views.map((view) => view.imageId),
    referenceViewId: 'img-3',
  });
  return { ...base, ...overrides };
}

function rationalFixture(): CalibrationResult {
  return makeFixture({
    model: 'rational',
    distortionModel: 'rational',
    distortionCoefficients: RATIONAL_D,
  });
}

function parseNumbers(source: string, pattern: RegExp): number[] {
  const match = pattern.exec(source);
  if (!match?.[1]) throw new Error(`Could not find numeric array matching ${pattern}`);
  return match[1].split(',').map((part) => Number(part.trim()));
}

function extractK(snippet: string, language: SnippetLanguage): number[] {
  if (language === 'python') return parseNumbers(snippet, /^K = np\.array\(\[([^\]]+)\]/m);
  if (language === 'cpp') {
    return parseNumbers(snippet, /const cv::Mat_<double> K = \(cv::Mat_<double>\(3, 3\) << ([^;]+)\);/);
  }
  return parseNumbers(snippet, /^const K_VALUES = \[([^\]]+)\];/m);
}

function extractD(snippet: string, language: SnippetLanguage): number[] {
  if (language === 'python') return parseNumbers(snippet, /^D = np\.array\(\[([^\]]+)\]/m);
  if (language === 'cpp') {
    return parseNumbers(snippet, /const cv::Mat_<double> D = \(cv::Mat_<double>\(1, \d+\) << ([^;]+)\);/);
  }
  return parseNumbers(snippet, /^const D_VALUES = \[([^\]]+)\];/m);
}

function extractPoseArray(snippet: string, language: SnippetLanguage, name: 'R' | 'RT' | 'C'): number[] {
  if (language === 'python') {
    return parseNumbers(snippet, new RegExp(`^${name} = np\\.array\\(\\[([^\\]]+)\\]`, 'm'));
  }
  if (language === 'cpp') {
    return parseNumbers(
      snippet,
      new RegExp(`const cv::Mat ${name} = \\(cv::Mat_<double>\\(\\d+, \\d+\\) << ([^;]+)\\);`),
    );
  }
  return parseNumbers(snippet, new RegExp(`^const ${name} = \\[([^\\]]+)\\];`, 'm'));
}

function expectNumbersClose(actual: number[], expected: readonly number[], digits = 8): void {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, index) => {
    expect(value).toBeCloseTo(expected[index]!, digits);
  });
}

function lineCount(snippet: string): number {
  return snippet.replace(/\n$/, '').split('\n').length;
}

describe('calibration snippets', () => {
  test('undistort snippets embed values, frame size, scaling helper and OpenCV calls in every language', () => {
    const result = makeFixture();
    const expectedPatterns: Record<SnippetLanguage, RegExp[]> = {
      python: [
        /import cv2/,
        /import numpy as np/,
        /def scale_intrinsics/,
        /scale_intrinsics\(K/,
        /cv2\.getOptimalNewCameraMatrix/,
        /cv2\.undistort\(image, K, D, newK\)/,
        /cv2\.imread\('photo\.jpg'\)/,
        /cv2\.imwrite\('undistorted\.png'/,
      ],
      typescript: [
        /declare const cv: any;/,
        /cv\.matFromArray\(3, 3, cv\.CV_64F/,
        /new cv\.Size\(/,
        /function scaleIntrinsics/,
        /scaleIntrinsics\(K_VALUES/,
        /cv\.getOptimalNewCameraMatrix/,
        /cv\.undistort\(src, dst, K, D, newK\)/,
        /cv\.imread\('photo\.jpg'\)/,
        /cv\.imshow\('undistorted\.png', dst\)/,
        /\.delete\(\)/,
        /finally/,
      ],
      cpp: [
        /cv::Mat_<double>/,
        /cv::Size/,
        /scaleIntrinsics\(/,
        /cv::getOptimalNewCameraMatrix/,
        /cv::undistort\(image, undistorted, K, D, newK\)/,
        /cv::imread\("photo\.jpg"\)/,
        /cv::imwrite\("undistorted\.png"/,
      ],
    };

    for (const language of LANGUAGES) {
      const snippet = calibrationSnippet({ result, alpha: 0.35, language, task: 'undistort' });
      expect(snippet).toContain('My Desk Rig');
      expect(snippet).toContain('schemaVersion 1');
      expect(snippet).toContain('1600 x 1200');
      expect(snippet).toContain('987.654321');
      expect(snippet).toContain('1.2345');
      expect(snippet).toContain('641.5');
      expect(snippet).toContain('982.25');
      expect(snippet).toContain('478.125');
      expect(snippet).toContain('0.35');
      expect(snippet).toContain('(x + 0.5) * s - 0.5');
      expect(snippet).toContain('1920 x 1440');
      expect(snippet).toMatch(/same camera, zoom and focus/);
      expect(snippet).toMatch(/largest fully valid rectangle/);
      expect(snippet).toMatch(/full frame/);
      expectNumbersClose(extractK(snippet, language), TEST_K);
      expectNumbersClose(extractD(snippet, language), STANDARD_D);
      for (const pattern of expectedPatterns[language]) {
        expect(snippet).toMatch(pattern);
      }
      expect(snippet.endsWith('\n')).toBe(true);
      expect(snippet.endsWith('\n\n')).toBe(false);
    }
  });

  test('rational note and exact 5 or 8 coefficient lengths appear only for the matching model', () => {
    const standardResult = makeFixture();
    const rationalResult = rationalFixture();
    for (const language of LANGUAGES) {
      for (const task of TASKS) {
        const standard = calibrationSnippet({ result: standardResult, alpha: 0.35, language, task });
        const rational = calibrationSnippet({ result: rationalResult, alpha: 0.35, language, task });

        expect(extractD(standard, language)).toHaveLength(5);
        expect(extractD(rational, language)).toHaveLength(8);
        expectNumbersClose(extractD(rational, language), RATIONAL_D);
        expect(rational).toContain('0.00000012345');
        expect(rational).toContain('all 8 coefficients as-is');
        expect(rational).toContain('CALIB_RATIONAL_MODEL');
        expect(standard).not.toContain('CALIB_RATIONAL_MODEL');
        expect(standard).not.toContain('Rational model');

        if (language === 'typescript') {
          expect(standard).toContain('cv.matFromArray(1, 5, cv.CV_64F, D_VALUES)');
          expect(rational).toContain('cv.matFromArray(1, 8, cv.CV_64F, D_VALUES)');
        }
        if (language === 'cpp') {
          expect(standard).toContain('cv::Mat_<double>(1, 5)');
          expect(rational).toContain('cv::Mat_<double>(1, 8)');
        }
      }
    }
  });

  test('pose snippets contain the pinned view, derived camera pose and projection calls in every language', () => {
    const result = makeFixture();
    const expected = computeExtrinsicPose(PINNED_RVEC, PINNED_TVEC);
    const expectedR = expected.boardInCamera.rotation;
    const expectedRT = expected.cameraInBoard.rotation;
    const expectedC = expected.cameraInBoard.center;
    expectNumbersClose([...result.views[2]!.cameraCenter], expectedC);

    const expectedPatterns: Record<SnippetLanguage, RegExp[]> = {
      python: [
        /cv2\.projectPoints\(world_point, rvec, tvec, K, D\)/,
        /cv2\.getOptimalNewCameraMatrix\(K, D, \(WIDTH, HEIGHT\), ALPHA/,
        /cv2\.undistortPoints\(original_px, K, D, P=newK\)/,
      ],
      typescript: [
        /declare const cv: any;/,
        /cv\.projectPoints\(worldPoint, rvec, tvec, K, D, originalPx, jacobian\)/,
        /cv\.getOptimalNewCameraMatrix\(K, D, new cv\.Size\(WIDTH, HEIGHT\), ALPHA/,
        /cv\.undistortPoints\(originalPx, undistortedPx, K, D, noR, newK\)/,
        /\.delete\(\)/,
        /finally/,
      ],
      cpp: [
        /cv::projectPoints\(worldPoint, rvec, tvec, K, D, originalPx\)/,
        /cv::getOptimalNewCameraMatrix\(K, D, cv::Size\(width, height\), alpha/,
        /cv::undistortPoints\(originalPx, undistortedPx, K, D, cv::noArray\(\), newK\)/,
      ],
    };

    for (const language of LANGUAGES) {
      const snippet = calibrationSnippet({ result, alpha: 0.35, language, task: 'pose' });
      expect(snippet).toContain('My Desk Rig');
      expect(snippet).toContain('view 3 of 3');
      expect(snippet).toContain('sheet plane z = 0 mm');
      expect(snippet).toContain('40.0, 25.0, 0.0');
      expect(snippet).toContain('0.35');
      expect(snippet).toMatch(/app's pinned/);
      expect(snippet).not.toContain('img-3');
      expectNumbersClose(extractK(snippet, language), TEST_K);
      expectNumbersClose(extractPoseArray(snippet, language, 'R'), expectedR);
      expectNumbersClose(extractPoseArray(snippet, language, 'RT'), expectedRT);
      expectNumbersClose(extractPoseArray(snippet, language, 'C'), expectedC);
      for (const pattern of expectedPatterns[language]) {
        expect(snippet).toMatch(pattern);
      }
      expect(lineCount(snippet)).toBeGreaterThanOrEqual(25);
      expect(lineCount(snippet)).toBeLessThanOrEqual(50);
      expect(snippet.endsWith('\n')).toBe(true);
      expect(snippet.endsWith('\n\n')).toBe(false);
    }
  });

  test('pose snippets require a pinned reference view', () => {
    const pinned = makeFixture();
    expect(hasPinnedReference(pinned)).toBe(true);

    const unpinned = makeFixture({ referenceViewId: null });
    const stale = makeFixture({ referenceViewId: 'missing-image' });
    expect(hasPinnedReference(unpinned)).toBe(false);
    expect(hasPinnedReference(stale)).toBe(false);

    for (const language of LANGUAGES) {
      for (const result of [unpinned, stale]) {
        expect(() => calibrationSnippet({ result, alpha: 0.35, language, task: 'pose' })).toThrow(/reference view/i);
      }
      expect(calibrationSnippet({ result: unpinned, alpha: 0.35, language, task: 'undistort' })).toContain(
        'getOptimalNewCameraMatrix',
      );
    }
  });

  test('alpha is clamped and negative zero or invalid tokens never leak into snippets', () => {
    const result = makeFixture();
    for (const language of LANGUAGES) {
      const high = calibrationSnippet({ result, alpha: 1.7, language, task: 'undistort' });
      const low = calibrationSnippet({ result, alpha: -0.4, language, task: 'undistort' });
      const onePattern: Record<SnippetLanguage, RegExp> = {
        python: /^ALPHA = 1\b/m,
        typescript: /^const ALPHA = 1;/m,
        cpp: /const double alpha = 1;/,
      };
      const zeroPattern: Record<SnippetLanguage, RegExp> = {
        python: /^ALPHA = 0\b/m,
        typescript: /^const ALPHA = 0;/m,
        cpp: /const double alpha = 0;/,
      };
      expect(high).toMatch(onePattern[language]);
      expect(low).toMatch(zeroPattern[language]);
      expect(high).not.toContain('1.7');
      expect(low).not.toContain('-0.4');
    }

    const negativeZero = makeFixture({ distortionCoefficients: [-0, 0.0876543, 0, -0, 0] });
    for (const language of LANGUAGES) {
      const snippet = calibrationSnippet({ result: negativeZero, alpha: 0.35, language, task: 'undistort' });
      expect(extractD(snippet, language)).toEqual([0, 0.0876543, 0, 0, 0]);
      expect(snippet).not.toContain('[-0');
      expect(snippet).not.toContain(', -0');
    }
  });

  test('snippets are deterministic, newline-terminated and free of invalid number tokens', () => {
    const results = [makeFixture(), rationalFixture()];
    for (const result of results) {
      for (const language of LANGUAGES) {
        for (const task of TASKS) {
          const input = { result, alpha: 0.35, language, task };
          const first = calibrationSnippet(input);
          const second = calibrationSnippet(input);
          expect(second).toBe(first);
          expect(first.endsWith('\n')).toBe(true);
          expect(first.endsWith('\n\n')).toBe(false);
          expect(first).not.toMatch(/\b(?:undefined|NaN|Infinity)\b/);
          expect(first).not.toMatch(/\d[eE][+-]?\d/);
        }
      }
    }
  });

  test('TypeScript snippets keep balanced braces and cleanup', () => {
    const result = makeFixture();
    for (const task of TASKS) {
      const snippet = calibrationSnippet({ result, alpha: 0.35, language: 'typescript', task });
      expect(snippet).toContain('getOptimalNewCameraMatrix');
      expect(snippet).toContain('.delete()');
      expect((snippet.match(/{/g) ?? []).length).toBe((snippet.match(/}/g) ?? []).length);
    }
  });

  test('file names slug the result name and MIME types are set', () => {
    expect(snippetFileName('My Board!', 'python', 'undistort')).toBe('my-board-undistort.py');
    expect(snippetFileName('My Board!', 'typescript', 'pose')).toBe('my-board-pose.ts');
    expect(snippetFileName('My Board!', 'cpp', 'undistort')).toBe('my-board-undistort.cpp');
    expect(snippetFileName('My Board!', 'python', 'pose')).toBe('my-board-pose.py');
    expect(snippetFileName('!!!', 'typescript', 'undistort')).toBe('calibration-undistort.ts');
    expect(snippetMimeType('python')).toBe('text/x-python');
    expect(snippetMimeType('typescript')).toBe('text/typescript');
    expect(snippetMimeType('cpp')).toBe('text/x-c++src');
  });
});
