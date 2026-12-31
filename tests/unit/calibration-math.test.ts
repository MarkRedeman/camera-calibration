import { describe, expect, test } from '@rstest/core';
import {
  aspectMatches,
  boardTiltDeg,
  computeExtrinsicPose,
  diagonalFovDeg,
  horizontalFovDeg,
  median,
  rodriguesToMatrix,
  scaleCameraMatrix,
  verticalFovDeg,
} from '@/lib/calibration/math';
import { computeSolveFingerprint } from '@/lib/calibration/fingerprint';
import { makeImage } from './helpers';

describe('calibration math', () => {
  test('rotation vector zero is identity', () => {
    expect(rodriguesToMatrix([0, 0, 0])).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  });

  test('90 degrees around z maps x to y', () => {
    const rotation = rodriguesToMatrix([0, 0, Math.PI / 2]);
    expect(rotation[0]).toBeCloseTo(0, 10);
    expect(rotation[1]).toBeCloseTo(-1, 10);
    expect(rotation[3]).toBeCloseTo(1, 10);
    expect(rotation[4]).toBeCloseTo(0, 10);
    expect(rotation[8]).toBeCloseTo(1, 10);
  });

  test('extrinsic pose inverts board pose', () => {
    const rvec = [0, 0, Math.PI / 2];
    const tvec = [10, 20, 500];
    const pose = computeExtrinsicPose(rvec, tvec);
    // R^T * t for a 90 degree z rotation is [ty, -tx, tz].
    expect(pose.cameraInBoard.center[0]).toBeCloseTo(-20, 8);
    expect(pose.cameraInBoard.center[1]).toBeCloseTo(10, 8);
    expect(pose.cameraInBoard.center[2]).toBeCloseTo(-500, 8);
    expect(pose.cameraInBoard.rotation).toEqual([
      pose.boardInCamera.rotation[0],
      pose.boardInCamera.rotation[3],
      pose.boardInCamera.rotation[6],
      pose.boardInCamera.rotation[1],
      pose.boardInCamera.rotation[4],
      pose.boardInCamera.rotation[7],
      pose.boardInCamera.rotation[2],
      pose.boardInCamera.rotation[5],
      pose.boardInCamera.rotation[8],
    ]);
  });

  test('board tilt is the angle between board normal and optical axis', () => {
    expect(boardTiltDeg([0, 0, 0])).toBeCloseTo(0, 8);
    expect(boardTiltDeg([0, Math.PI / 6, 0])).toBeCloseTo(30, 6);
    // A 180-degree board flip still faces the camera.
    expect(boardTiltDeg([0, 0, Math.PI])).toBeCloseTo(0, 6);
  });

  test('camera matrix scaling follows the pixel-centre convention', () => {
    const scaled = scaleCameraMatrix([1000, 0, 640, 0, 1000, 480, 0, 0, 1], { width: 1280, height: 960 }, { width: 1600, height: 1200 });
    expect(scaled[0]).toBeCloseTo(1250, 8);
    expect(scaled[2]).toBeCloseTo(800.125, 8);
    expect(scaled[4]).toBeCloseTo(1250, 8);
    expect(scaled[5]).toBeCloseTo(600.125, 8);
    expect(scaled[8]).toBe(1);
  });

  test('field of view helpers', () => {
    expect(horizontalFovDeg(1000, 2000)).toBeCloseTo(90, 8);
    expect(verticalFovDeg(1000, 1000)).toBeCloseTo(53.1301, 3);
    expect(diagonalFovDeg(1000, 1000, 1000, 1000)).toBeCloseTo(2 * Math.atan(Math.SQRT2 / 2) * 180 / Math.PI, 6);
  });

  test('aspect matching tolerates rounding but rejects portrait versus landscape', () => {
    expect(aspectMatches({ width: 4000, height: 3000 }, { width: 1600, height: 1200 })).toBe(true);
    expect(aspectMatches({ width: 1920, height: 1080 }, { width: 1280, height: 960 })).toBe(false);
  });

  test('median handles even and odd lists', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBe(0);
  });

  test('solve fingerprint changes with model, images, corners or square size', () => {
    const target = { kind: 'checkerboard' as const, innerCols: 8, innerRows: 5, squareSizeMm: 20 };
    const a = makeImage({ id: 'a' });
    const b = makeImage({ id: 'b' });
    const base = computeSolveFingerprint(target, 'standard', [a, b]);
    expect(computeSolveFingerprint(target, 'standard', [a, b])).toBe(base);
    expect(computeSolveFingerprint(target, 'rational', [a, b])).not.toBe(base);
    expect(computeSolveFingerprint(target, 'standard', [a])).not.toBe(base);
    expect(computeSolveFingerprint({ ...target, squareSizeMm: 25 }, 'standard', [a, b])).not.toBe(base);
    const moved = makeImage({ id: 'b', detection: { corners: [1, 2, 3, 4, 5, 6, 7, 8], cornerCount: 4 } });
    expect(computeSolveFingerprint(target, 'standard', [a, moved])).not.toBe(base);
  });
});
