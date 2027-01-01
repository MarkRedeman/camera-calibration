import { DEFAULT_TARGET_SPEC, squareColumns, squareRows } from '@/features/targets/target';

export const columns = squareColumns(DEFAULT_TARGET_SPEC);
export const rows = squareRows(DEFAULT_TARGET_SPEC);
export const square = DEFAULT_TARGET_SPEC.squareSizeMm;
export const frame = { width: 640, height: 480 };
export const initialModel = { tilt: -18, distance: 245, focal: 540, distortion: -0.4 };
export type CameraModel = typeof initialModel;

/** Centred sheet coordinates (mm) → OpenCV camera coordinates → distorted pixels.
 * Use one radial coefficient and square pixels so each step can be inspected. */
export function project(model: CameraModel, col: number, row: number) {
  const bx = (col - columns / 2) * square;
  const by = (row - rows / 2) * square;
  const angle = model.tilt * Math.PI / 180;
  const X = bx * Math.cos(angle);
  const Y = by;
  const Z = model.distance - bx * Math.sin(angle);
  const x = X / Z;
  const y = Y / Z;
  const radiusSquared = x * x + y * y;
  const scale = 1 + model.distortion * radiusSquared;
  const u = frame.width / 2 + model.focal * x * scale;
  const v = frame.height / 2 + model.focal * y * scale;
  return { col, row, bx, by, X, Y, Z, x, y, radiusSquared, scale, u, v };
}

export type ProjectedCorner = ReturnType<typeof project>;

export function innerCorners(model: CameraModel) {
  return Array.from({ length: (columns - 1) * (rows - 1) }, (_, i) =>
    project(model, i % (columns - 1) + 1, Math.floor(i / (columns - 1)) + 1));
}

/** Sample edges between intersections: straight edges become curves under distortion. */
export function projectedOutline(model: CameraModel, col: number, row: number, w: number, h: number) {
  const points: string[] = [];
  function edge(c: number, r: number, dx: number, dy: number) {
    const count = Math.ceil(5 * Math.max(Math.abs(dx), Math.abs(dy)));
    for (let i = 0; i < count; i++) {
      const { u, v } = project(model, c + dx * i / count, r + dy * i / count);
      points.push(`${u.toFixed(2)},${v.toFixed(2)}`);
    }
  }
  edge(col, row, w, 0);
  edge(col + w, row, 0, h);
  edge(col + w, row + h, -w, 0);
  edge(col, row + h, 0, -h);
  return points.join(' ');
}
