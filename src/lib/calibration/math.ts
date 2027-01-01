import type { ExtrinsicPose } from '@/features/calibrate/calibration';

export type Mat3 = [number, number, number, number, number, number, number, number, number];
export type Vec3 = [number, number, number];

export function rodriguesToMatrix(rvec: readonly number[]): Mat3 {
  const rx = rvec[0] ?? 0;
  const ry = rvec[1] ?? 0;
  const rz = rvec[2] ?? 0;
  const theta = Math.hypot(rx, ry, rz);
  const x = [rx, ry, rz] as const;
  const kx: Mat3 = [0, -rz, ry, rz, 0, -rx, -ry, rx, 0];

  let a: number;
  let b: number;
  if (theta < 1e-8) {
    a = 1;
    b = 0.5;
  } else {
    a = Math.sin(theta) / theta;
    b = (1 - Math.cos(theta)) / (theta * theta);
  }

  const out = new Array<number>(9).fill(0) as Mat3;
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      let k2 = 0;
      for (let k = 0; k < 3; k += 1) {
        k2 += kx[row * 3 + k]! * kx[k * 3 + col]!;
      }
      out[row * 3 + col] =
        (row === col ? 1 : 0) + a * kx[row * 3 + col]! + b * k2;
    }
  }
  // Keep x in the expression so no-unused-locals stays honest if the formula changes.
  void x;
  return out;
}

export function transpose3(m: readonly number[]): Mat3 {
  return [m[0]!, m[3]!, m[6]!, m[1]!, m[4]!, m[7]!, m[2]!, m[5]!, m[8]!];
}

export function multiplyMat3Vec3(m: readonly number[], v: readonly number[]): Vec3 {
  return [
    m[0]! * v[0]! + m[1]! * v[1]! + m[2]! * v[2]!,
    m[3]! * v[0]! + m[4]! * v[1]! + m[5]! * v[2]!,
    m[6]! * v[0]! + m[7]! * v[1]! + m[8]! * v[2]!,
  ];
}

export function multiplyMat3(a: readonly number[], b: readonly number[]): Mat3 {
  const out = new Array<number>(9).fill(0) as Mat3;
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      out[row * 3 + col] =
        a[row * 3]! * b[col]! +
        a[row * 3 + 1]! * b[3 + col]! +
        a[row * 3 + 2]! * b[6 + col]!;
    }
  }
  return out;
}

export function computeExtrinsicPose(rvec: readonly number[], tvec: readonly number[]): ExtrinsicPose {
  const rotation = rodriguesToMatrix(rvec);
  const rotationInverse = transpose3(rotation);
  const t: Vec3 = [tvec[0] ?? 0, tvec[1] ?? 0, tvec[2] ?? 0];
  const rotatedT = multiplyMat3Vec3(rotationInverse, t);
  const center: Vec3 = [-rotatedT[0], -rotatedT[1], -rotatedT[2]];
  return {
    boardInCamera: {
      rvec: [rvec[0] ?? 0, rvec[1] ?? 0, rvec[2] ?? 0],
      tvec: t,
      rotation: [...rotation],
      translation: t,
    },
    cameraInBoard: {
      rotation: [...rotationInverse],
      translation: center,
      center,
    },
  };
}

export function boardTiltDeg(rvec: readonly number[]): number {
  const rotation = rodriguesToMatrix(rvec);
  const normalZ = Math.min(1, Math.max(-1, Math.abs(rotation[8])));
  return (Math.acos(normalZ) * 180) / Math.PI;
}

export function vectorNorm(v: readonly number[]): number {
  return Math.hypot(...v);
}

/**
 * Scale a camera matrix from one pixel grid to another using the same
 * pixel-centre convention as image resampling:
 *   x' = (x + 0.5) * sx - 0.5
 */
export function scaleCameraMatrix(
  matrix: readonly number[],
  from: { width: number; height: number },
  to: { width: number; height: number },
): number[] {
  const sx = to.width / from.width;
  const sy = to.height / from.height;
  const fx = matrix[0]! * sx;
  const skew = matrix[1]! * sx;
  const cx = (matrix[2]! + 0.5) * sx - 0.5;
  const fy = matrix[4]! * sy;
  const cy = (matrix[5]! + 0.5) * sy - 0.5;
  return [fx, skew, cx, 0, fy, cy, 0, 0, 1];
}

export function horizontalFovDeg(fx: number, width: number): number {
  return (2 * Math.atan(width / (2 * fx)) * 180) / Math.PI;
}

export function verticalFovDeg(fy: number, height: number): number {
  return (2 * Math.atan(height / (2 * fy)) * 180) / Math.PI;
}

export function diagonalFovDeg(fx: number, fy: number, width: number, height: number): number {
  const diag = Math.hypot(width, height);
  const f = Math.hypot(fx, fy) / Math.SQRT2;
  return (2 * Math.atan(diag / (2 * f)) * 180) / Math.PI;
}

export function aspectMatches(
  a: { width: number; height: number },
  b: { width: number; height: number },
  tolerance = 0.01,
): boolean {
  const ra = a.width / a.height;
  const rb = b.width / b.height;
  return Math.abs(ra - rb) / Math.max(ra, rb) <= tolerance;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

export function correctionResiduals(params: { k1: number; k2: number; k3: number; k4?: number; k5?: number; k6?: number }, maxRadius: number): number[] {
  const values: number[] = [];
  for (let i = 0; i <= 40; i += 1) {
    const r = (i / 40) * maxRadius;
    const r2 = r * r;
    const r4 = r2 * r2;
    const r6 = r4 * r2;
    values.push(1 + params.k1 * r2 + params.k2 * r4 + params.k3 * r6);
  }
  return values;
}
