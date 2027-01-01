import { expect, test } from '@rstest/core';
import { columns, frame, initialModel, innerCorners, project, rows } from '@/features/home/projection';

test('the front-facing sheet projects around the principal point with depth in mm', () => {
  const model = { tilt: 0, distance: 250, focal: 500, distortion: 0 };
  expect(project(model, columns / 2, rows / 2)).toMatchObject({ u: 320, v: 240 });
  expect(project(model, 8, 1)).toMatchObject({ X: 70, Y: -40, Z: 250, u: 460, v: 160 });
  expect(project({ ...model, distance: 500 }, 8, 1)).toMatchObject({ u: 390, v: 200 });
});

test('tilt changes depth and negative radial distortion draws a corner inward', () => {
  const model = { ...initialModel, tilt: 30, distortion: 0 };
  const ideal = project(model, 8, 1);
  const distorted = project({ ...model, distortion: -0.4 }, 8, 1);
  expect(ideal.Z).toBeCloseTo(model.distance - 35);
  expect(distorted.u).toBeLessThan(ideal.u);
  expect(distorted.v).toBeGreaterThan(ideal.v);
  expect(distorted.scale).toBeCloseTo(1 - 0.4 * (ideal.x ** 2 + ideal.y ** 2));
});

test('all 40 selectable corners stay in frame at the control limits', () => {
  for (const tilt of [-35, 0, 35]) {
    for (const distortion of [-0.65, 0.45]) {
      const points = innerCorners({ tilt, distance: 220, focal: 580, distortion });
      expect(points).toHaveLength(40);
      expect(points.every(({ u, v }) => u > 0 && u < frame.width && v > 0 && v < frame.height)).toBe(true);
    }
  }
});
