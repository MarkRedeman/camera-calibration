import type { StlSheetOptions } from '@/lib/sheets/geometry';
import type { PdfSheetOptions } from '@/lib/sheets/pdf';

export type CharucoDictionaryId = 'APRILTAG_36H11';

export interface CheckerboardSpec {
  kind: 'checkerboard';
  /** Number of inner corners along the horizontal axis of the board. */
  innerCols: number;
  /** Number of inner corners along the vertical axis of the board. */
  innerRows: number;
  /** Physical size of one square in millimetres. */
  squareSizeMm: number;
}

export interface CharucoSpec {
  kind: 'charuco';
  /** Number of chessboard squares per row. */
  squaresX: number;
  /** Number of chessboard squares per column. */
  squaresY: number;
  /** Physical size of one chessboard square in millimetres. */
  squareSizeMm: number;
  /** Physical size of one AprilTag marker in millimetres. */
  markerSizeMm: number;
  dictionary: CharucoDictionaryId;
  /** OpenCV's pre-4.6 checkerboard parity; false matches the current default. */
  legacyPattern?: boolean;
}

export type TargetSpec = CheckerboardSpec | CharucoSpec;

export interface SheetOptions {
  printMode: 'paper' | 'plate';
  pdf: PdfSheetOptions;
  stl: StlSheetOptions;
  bedId: string;
}

export interface SavedTarget extends SheetOptions {
  id: string;
  name: string;
  spec: TargetSpec;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_TARGET_SPEC: CheckerboardSpec = {
  kind: 'checkerboard',
  innerCols: 8,
  innerRows: 5,
  squareSizeMm: 20,
};

export const DEFAULT_CHARUCO_SPEC: CharucoSpec = {
  kind: 'charuco',
  squaresX: 6,
  squaresY: 4,
  squareSizeMm: 30,
  markerSizeMm: 22.5,
  dictionary: 'APRILTAG_36H11',
  legacyPattern: false,
};

export const CHARUCO_DICTIONARIES: Record<
  CharucoDictionaryId,
  { label: string; shortLabel: string; markerBits: number }
> = {
  APRILTAG_36H11: { label: 'AprilTag 36h11', shortLabel: 'AprilTag 36h11', markerBits: 6 },
};

/**
 * The ChArUco STL generator samples the OpenCV-rendered board on a 32-cell
 * grid per square, which aligns bit-for-bit with AprilTag 36h11 markers when
 * the marker is 75% of the square (24 cells for 8 modules of 3 cells).
 */
export const CHARUCO_STL_MARKER_RATIO = 0.75;

/** Minimum number of interpolated ChArUco corners for a usable capture. */
export const MIN_CHARUCO_CORNERS = 6;

export function isCheckerboard(spec: TargetSpec): spec is CheckerboardSpec {
  return spec.kind === 'checkerboard';
}

export function isCharuco(spec: TargetSpec): spec is CharucoSpec {
  return spec.kind === 'charuco';
}

/** Number of chessboard squares across (not inner corners for a checkerboard). */
export function squareColumns(spec: TargetSpec): number {
  return isCheckerboard(spec) ? spec.innerCols + 1 : spec.squaresX;
}

export function squareRows(spec: TargetSpec): number {
  return isCheckerboard(spec) ? spec.innerRows + 1 : spec.squaresY;
}

export function boardWidthMm(spec: TargetSpec): number {
  return squareColumns(spec) * spec.squareSizeMm;
}

export function boardHeightMm(spec: TargetSpec): number {
  return squareRows(spec) * spec.squareSizeMm;
}

/** Maximum usable point count per view: inner corners or ChArUco corner candidates. */
export function innerCornerCount(spec: TargetSpec): number {
  if (isCheckerboard(spec)) return spec.innerCols * spec.innerRows;
  return Math.max(0, spec.squaresX - 1) * Math.max(0, spec.squaresY - 1);
}

export function isCheckerboardCellDark(col: number, row: number): boolean {
  return (col + row) % 2 === 1;
}

export function validateTargetSpec(spec: TargetSpec): string[] {
  const errors: string[] = [];
  if (isCheckerboard(spec)) {
    if (!Number.isInteger(spec.innerCols) || spec.innerCols < 3 || spec.innerCols > 20) {
      errors.push('Inner corner columns must be a whole number between 3 and 20.');
    }
    if (!Number.isInteger(spec.innerRows) || spec.innerRows < 3 || spec.innerRows > 15) {
      errors.push('Inner corner rows must be a whole number between 3 and 15.');
    }
    if (!Number.isFinite(spec.squareSizeMm) || spec.squareSizeMm < 5 || spec.squareSizeMm > 150) {
      errors.push('Square size must be between 5 mm and 150 mm.');
    }
    if (spec.innerCols === spec.innerRows) {
      errors.push('Use a board with a different number of rows and columns so its orientation is unambiguous.');
    }
    return errors;
  }

  if (!Number.isInteger(spec.squaresX) || spec.squaresX < 3 || spec.squaresX > 20) {
    errors.push('Square columns must be a whole number between 3 and 20.');
  }
  if (!Number.isInteger(spec.squaresY) || spec.squaresY < 3 || spec.squaresY > 15) {
    errors.push('Square rows must be a whole number between 3 and 15.');
  }
  if (squareColumns(spec) * squareRows(spec) > 587 * 2) {
    errors.push('This ChArUco board needs more AprilTag 36h11 markers than the dictionary provides.');
  }
  if (!Number.isFinite(spec.squareSizeMm) || spec.squareSizeMm < 5 || spec.squareSizeMm > 150) {
    errors.push('Square size must be between 5 mm and 150 mm.');
  }
  if (!Number.isFinite(spec.markerSizeMm) || spec.markerSizeMm <= 0) {
    errors.push('Marker size must be a positive number of millimetres.');
  } else if (spec.markerSizeMm >= spec.squareSizeMm) {
    errors.push('Marker size must be smaller than the square size (75% is the recommended ratio).');
  } else if (spec.markerSizeMm < spec.squareSizeMm * 0.2) {
    errors.push('Marker size is too small to detect reliably; use at least 20% of the square size.');
  }
  if (spec.dictionary !== 'APRILTAG_36H11') {
    errors.push('Only the AprilTag 36h11 dictionary is supported.');
  }
  return errors;
}

export function isCharucoStlAligned(spec: TargetSpec): boolean {
  return isCharuco(spec) && Math.abs(spec.markerSizeMm / spec.squareSizeMm - CHARUCO_STL_MARKER_RATIO) <= 0.005;
}

export function targetLabel(spec: TargetSpec): string {
  if (isCheckerboard(spec)) return `${spec.innerCols} × ${spec.innerRows} corners · ${spec.squareSizeMm} mm`;
  return `${spec.squaresX} × ${spec.squaresY} squares · ${spec.squareSizeMm} mm · AprilTag 36h11`;
}

export function targetSummary(spec: TargetSpec): { primary: string; secondary: string; corners: string } {
  if (isCheckerboard(spec)) {
    return {
      primary: `${spec.innerCols} × ${spec.innerRows} inner corners`,
      secondary: `${spec.squareSizeMm} mm squares`,
      corners: `${innerCornerCount(spec)} corners per view`,
    };
  }
  return {
    primary: `${spec.squaresX} × ${spec.squaresY} squares`,
    secondary: `${spec.squareSizeMm} mm squares · ${spec.markerSizeMm} mm markers`,
    corners: `up to ${innerCornerCount(spec)} corners per view`,
  };
}

export function targetKindLabel(spec: TargetSpec): string {
  return isCheckerboard(spec) ? 'Checkerboard' : 'ChArUco · AprilTag 36h11';
}

/**
 * Two targets with the same detection key accept the same captured photos.
 * For a checkerboard the physical square size only scales metric object
 * points; for ChArUco every geometry parameter changes the board image and
 * therefore changes detection.
 */
export function targetDetectionKey(spec: TargetSpec): string {
  if (isCheckerboard(spec)) {
    return JSON.stringify({ kind: spec.kind, innerCols: spec.innerCols, innerRows: spec.innerRows });
  }
  return JSON.stringify({
    kind: spec.kind,
    squaresX: spec.squaresX,
    squaresY: spec.squaresY,
    squareSizeMm: spec.squareSizeMm,
    markerSizeMm: spec.markerSizeMm,
    dictionary: spec.dictionary,
    legacyPattern: Boolean(spec.legacyPattern),
  });
}

export function targetsShareDetections(a: TargetSpec, b: TargetSpec): boolean {
  return targetDetectionKey(a) === targetDetectionKey(b);
}
