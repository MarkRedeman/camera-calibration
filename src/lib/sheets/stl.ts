import type { TargetSpec } from '@/features/targets/target';
import { isCharuco } from '@/features/targets/target';
import type { SheetGeometry, StlRaisedRect, StlSheetOptions } from './geometry';

export type StlPart = 'combined' | 'base' | 'pads';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Triangle {
  normal: Vec3;
  a: Vec3;
  b: Vec3;
  c: Vec3;
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v.x, v.y, v.z);
  if (length === 0) return { x: 0, y: 0, z: 0 };
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

function quad(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3): Triangle[] {
  const normal = normalize(cross(subtract(p1, p0), subtract(p2, p0)));
  return [
    { normal, a: p0, b: p1, c: p2 },
    { normal, a: p0, b: p2, c: p3 },
  ];
}

/** Axis-aligned box with outward-facing counter-clockwise triangles. */
function boxTriangles(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number): Triangle[] {
  const p = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
  return [
    // bottom (-Z)
    ...quad(p(minX, minY, minZ), p(minX, maxY, minZ), p(maxX, maxY, minZ), p(maxX, minY, minZ)),
    // top (+Z)
    ...quad(p(minX, minY, maxZ), p(maxX, minY, maxZ), p(maxX, maxY, maxZ), p(minX, maxY, maxZ)),
    // front (-Y)
    ...quad(p(minX, minY, minZ), p(maxX, minY, minZ), p(maxX, minY, maxZ), p(minX, minY, maxZ)),
    // back (+Y)
    ...quad(p(minX, maxY, minZ), p(minX, maxY, maxZ), p(maxX, maxY, maxZ), p(maxX, maxY, minZ)),
    // left (-X)
    ...quad(p(minX, minY, minZ), p(minX, minY, maxZ), p(minX, maxY, maxZ), p(minX, maxY, minZ)),
    // right (+X)
    ...quad(p(maxX, minY, minZ), p(maxX, maxY, minZ), p(maxX, maxY, maxZ), p(maxX, minY, maxZ)),
  ];
}

function padTriangles(rect: StlRaisedRect, geometry: SheetGeometry): Triangle[] {
  // Flip y so the STL origin is the bottom-left of the plate (standard slicer
  // orientation), while the 2D sheet uses top-left origin.
  const x0 = rect.xMm;
  const x1 = rect.xMm + rect.widthMm;
  const y0 = geometry.totalHeightMm - (rect.yMm + rect.heightMm);
  const y1 = geometry.totalHeightMm - rect.yMm;
  const z0 = geometry.baseThicknessMm;
  const z1 = geometry.baseThicknessMm + geometry.padReliefMm;
  return boxTriangles(x0, y0, z0, x1, y1, z1);
}

export function buildStlTriangles(geometry: SheetGeometry, part: StlPart = 'combined'): Triangle[] {
  const base =
    part === 'pads'
      ? []
      : boxTriangles(0, 0, 0, geometry.totalWidthMm, geometry.totalHeightMm, geometry.baseThicknessMm);
  const pads =
    part === 'base'
      ? []
      : geometry.raisedRects.flatMap((rect) => padTriangles(rect, geometry));
  return [...base, ...pads];
}

export function encodeBinaryStl(triangles: readonly Triangle[], headerText = 'Camera Calibration Lab - calibration plate'): Uint8Array {
  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buffer);
  const header = new TextEncoder().encode(headerText).slice(0, 79);
  new Uint8Array(buffer, 0, 80).set(header);
  view.setUint32(80, triangles.length, true);

  let offset = 84;
  for (const triangle of triangles) {
    for (const value of [triangle.normal.x, triangle.normal.y, triangle.normal.z]) {
      view.setFloat32(offset, value, true);
      offset += 4;
    }
    for (const vertex of [triangle.a, triangle.b, triangle.c]) {
      view.setFloat32(offset, vertex.x, true);
      offset += 4;
      view.setFloat32(offset, vertex.y, true);
      offset += 4;
      view.setFloat32(offset, vertex.z, true);
      offset += 4;
    }
    view.setUint16(offset, 0, true);
    offset += 2;
  }
  return new Uint8Array(buffer);
}

export function generateSheetStl(
  geometry: SheetGeometry,
  part: StlPart = 'combined',
): Uint8Array {
  return encodeBinaryStl(buildStlTriangles(geometry, part));
}

export function stlFileName(spec: TargetSpec, part: StlPart): string {
  const suffix = part === 'combined' ? '' : `_${part}`;
  if (isCharuco(spec)) {
    return `charuco_${spec.squaresX}x${spec.squaresY}_${spec.squareSizeMm}mm_${spec.markerSizeMm}mm${suffix}.stl`;
  }
  return `checkerboard_${spec.innerCols}x${spec.innerRows}_${spec.squareSizeMm}mm${suffix}.stl`;
}

export { normalize as normalizeVector };
export type { Triangle, Vec3 };
export type { StlSheetOptions };
