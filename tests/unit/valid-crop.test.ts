import { expect, test } from '@rstest/core';
import { validCrop } from '@/lib/calibration/validCrop';

test('a curved valid area loses its invalid corners when cropped', () => {
  const xs = new Float32Array([
    -1, -1, 2, -1, -1,
    -1, 1, 2, 3, -1,
    0, 1, 2, 3, 4,
    -1, 1, 2, 3, -1,
    -1, -1, 2, -1, -1,
  ]);
  expect(validCrop(xs, new Float32Array(25), 5, 5)).toEqual({ x: 1, y: 1, width: 3, height: 3 });
});

test('crop includes the last row and column and rejects an empty area', () => {
  const xs = new Float32Array(12);
  const ys = new Float32Array(12);
  expect(validCrop(xs, ys, 4, 3)).toEqual({ x: 0, y: 0, width: 4, height: 3 });
  expect(() => validCrop(xs, ys.fill(3), 4, 3)).toThrow(/No valid image area/);
});
