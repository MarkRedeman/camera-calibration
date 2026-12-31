export type CheckerboardSpec = {
  kind: 'checkerboard';
  /** Number of inner corners along the horizontal axis of the board. */
  innerCols: number;
  /** Number of inner corners along the vertical axis of the board. */
  innerRows: number;
  /** Physical size of one square in millimetres. */
  squareSizeMm: number;
};

export type TargetSpec = CheckerboardSpec;

export interface SavedTarget {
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

export function squareColumns(spec: CheckerboardSpec): number {
  return spec.innerCols + 1;
}

export function squareRows(spec: CheckerboardSpec): number {
  return spec.innerRows + 1;
}

export function boardWidthMm(spec: CheckerboardSpec): number {
  return squareColumns(spec) * spec.squareSizeMm;
}

export function boardHeightMm(spec: CheckerboardSpec): number {
  return squareRows(spec) * spec.squareSizeMm;
}

export function innerCornerCount(spec: CheckerboardSpec): number {
  return spec.innerCols * spec.innerRows;
}

export function isCheckerboardCellDark(col: number, row: number): boolean {
  return (col + row) % 2 === 1;
}

export function validateTargetSpec(spec: CheckerboardSpec): string[] {
  const errors: string[] = [];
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

export function targetLabel(spec: CheckerboardSpec): string {
  return `${spec.innerCols} × ${spec.innerRows} corners · ${spec.squareSizeMm} mm`;
}
