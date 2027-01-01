import type { CapturedImage } from '@/features/capture/capture';
import type { CheckerboardSpec, TargetSpec } from '@/features/targets/target';
import { isCheckerboard } from '@/features/targets/target';

export interface CoverageCell {
  col: number;
  row: number;
  count: number;
}

export function cellIndexForImage(image: CapturedImage): number {
  const { corners, cornerCount } = image.detection;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < cornerCount; i += 1) {
    sx += corners[i * 2] ?? 0;
    sy += corners[i * 2 + 1] ?? 0;
  }
  const cx = sx / cornerCount / image.workingWidth;
  const cy = sy / cornerCount / image.workingHeight;
  const col = Math.min(2, Math.max(0, Math.floor(cx * 3)));
  const row = Math.min(2, Math.max(0, Math.floor(cy * 3)));
  return row * 3 + col;
}

export function coverageCounts(images: readonly CapturedImage[]): CoverageCell[] {
  const counts = new Array<number>(9).fill(0);
  for (const image of images) counts[cellIndexForImage(image)]! += 1;
  return counts.map((count, index) => ({ col: index % 3, row: Math.floor(index / 3), count }));
}

export interface PoseSummary {
  tiltedLeft: number;
  tiltedRight: number;
  tiltedUp: number;
  tiltedDown: number;
  rotated: number;
  closeUp: number;
  distant: number;
  frontal: number;
}

interface CornerQuad {
  tl: [number, number];
  tr: [number, number];
  bl: [number, number];
  br: [number, number];
  width: number;
  height: number;
}

function cornerAt(image: CapturedImage, col: number, row: number, spec: CheckerboardSpec): [number, number] {
  const index = (row * spec.innerCols + col) * 2;
  return [image.detection.corners[index] ?? 0, image.detection.corners[index + 1] ?? 0];
}

export function cornerQuad(image: CapturedImage, spec: CheckerboardSpec): CornerQuad {
  return {
    tl: cornerAt(image, 0, 0, spec),
    tr: cornerAt(image, spec.innerCols - 1, 0, spec),
    bl: cornerAt(image, 0, spec.innerRows - 1, spec),
    br: cornerAt(image, spec.innerCols - 1, spec.innerRows - 1, spec),
    width: image.workingWidth,
    height: image.workingHeight,
  };
}

function distance(a: readonly number[], b: readonly number[]): number {
  return Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0));
}

export function summarizePoses(images: readonly CapturedImage[], spec: TargetSpec): PoseSummary {
  const summary: PoseSummary = {
    tiltedLeft: 0,
    tiltedRight: 0,
    tiltedUp: 0,
    tiltedDown: 0,
    rotated: 0,
    closeUp: 0,
    distant: 0,
    frontal: 0,
  };
  if (!isCheckerboard(spec)) {
    // ChArUco views expose an unordered subset of corners. Use their spread
    // and principal axis for the generic close-up / rotated / distant hints;
    // the directional tilt chips are only shown for checkerboards.
    for (const image of images) {
      const { corners, cornerCount } = image.detection;
      const n = Math.max(1, cornerCount);
      let sumX = 0;
      let sumY = 0;
      for (let i = 0; i < cornerCount; i += 1) {
        sumX += corners[i * 2] ?? 0;
        sumY += corners[i * 2 + 1] ?? 0;
      }
      const meanX = sumX / n;
      const meanY = sumY / n;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let sxx = 0;
      let syy = 0;
      let sxy = 0;
      for (let i = 0; i < cornerCount; i += 1) {
        const x = corners[i * 2] ?? 0;
        const y = corners[i * 2 + 1] ?? 0;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        sxx += (x - meanX) ** 2;
        syy += (y - meanY) ** 2;
        sxy += (x - meanX) * (y - meanY);
      }
      const fraction = ((maxX - minX) * (maxY - minY)) / (image.workingWidth * image.workingHeight);
      if (fraction > 0.14) summary.closeUp += 1;
      else if (fraction < 0.045) summary.distant += 1;
      const angle = (0.5 * Math.atan2(2 * sxy, sxx - syy) * 180) / Math.PI;
      if (Math.abs(angle) > 8) summary.rotated += 1;
    }
    return summary;
  }

  for (const image of images) {
    const q = cornerQuad(image, spec);
    const topWidth = distance(q.tl, q.tr);
    const bottomWidth = distance(q.bl, q.br);
    const leftHeight = distance(q.tl, q.bl);
    const rightHeight = distance(q.tr, q.br);
    const horizontalRatio = Math.log(Math.max(1, topWidth) / Math.max(1, bottomWidth));
    const verticalRatio = Math.log(Math.max(1, leftHeight) / Math.max(1, rightHeight));
    const tx = q.tr[0] - q.tl[0];
    const ty = q.tr[1] - q.tl[1];
    const angle = (Math.atan2(ty, tx) * 180) / Math.PI;

    if (horizontalRatio > 0.06) summary.tiltedLeft += 1;
    else if (horizontalRatio < -0.06) summary.tiltedRight += 1;
    if (verticalRatio > 0.06) summary.tiltedUp += 1;
    else if (verticalRatio < -0.06) summary.tiltedDown += 1;

    if (Math.abs(angle) > 8) summary.rotated += 1;

    const padArea =
      Math.abs((q.tr[0] - q.tl[0]) * (q.bl[1] - q.tl[1]) - (q.tr[1] - q.tl[1]) * (q.bl[0] - q.tl[0])) +
      Math.abs((q.br[0] - q.tr[0]) * (q.bl[1] - q.tr[1]) - (q.br[1] - q.tr[1]) * (q.bl[0] - q.tr[0]));
    const area = padArea / 2;
    const fraction = area / (q.width * q.height);
    if (fraction > 0.14) summary.closeUp += 1;
    else if (fraction < 0.045) summary.distant += 1;

    if (Math.abs(horizontalRatio) <= 0.06 && Math.abs(verticalRatio) <= 0.06) summary.frontal += 1;
  }
  return summary;
}

/** Mean corner distance between two views after normalising to the same frame. */
export function meanCornerDistance(
  cornersA: readonly number[],
  sizeA: { width: number; height: number },
  cornersB: readonly number[],
  sizeB: { width: number; height: number },
): number {
  const count = Math.min(cornersA.length, cornersB.length) / 2;
  if (count === 0) return Infinity;
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const ax = ((cornersA[i * 2] ?? 0) / sizeA.width) * sizeB.width;
    const ay = ((cornersA[i * 2 + 1] ?? 0) / sizeA.height) * sizeB.height;
    total += Math.hypot(ax - (cornersB[i * 2] ?? 0), ay - (cornersB[i * 2 + 1] ?? 0));
  }
  return total / count;
}
