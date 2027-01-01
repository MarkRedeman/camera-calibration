import {
  boardHeightMm,
  boardWidthMm,
  isCheckerboardCellDark,
  isCharucoStlAligned,
  squareColumns,
  squareRows,
} from '@/features/targets/target';
import type { CharucoSpec, CheckerboardSpec, TargetSpec } from '@/features/targets/target';
import type { CharucoPattern } from '@/features/engine';

export interface StlSheetOptions {
  /** Width of the border around the patterned squares, in millimetres. */
  borderMm: number;
  /** Thickness of the flat substrate. */
  baseThicknessMm: number;
  /** How far the contrasting pads stand above the substrate. */
  padReliefMm: number;
  /** Raise the light squares instead of the dark ones. */
  invertParity: boolean;
}

export const DEFAULT_STL_OPTIONS: StlSheetOptions = {
  borderMm: 12,
  baseThicknessMm: 4,
  padReliefMm: 0.4,
  invertParity: false,
};

export interface SheetSquare {
  col: number;
  row: number;
  /** Top-left corner in millimetres, x right, y down. */
  xMm: number;
  yMm: number;
  sizeMm: number;
  /** True when the square is part of the contrasting raised pad set. */
  raised: boolean;
  dark: boolean;
}

/** A solid raised rectangle in top-left millimetre coordinates. */
export interface StlRaisedRect {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface SheetGeometry {
  spec: TargetSpec;
  squareCols: number;
  squareRows: number;
  patternWidthMm: number;
  patternHeightMm: number;
  borderMm: number;
  totalWidthMm: number;
  totalHeightMm: number;
  baseThicknessMm: number;
  padReliefMm: number;
  totalHeightWithPadsMm: number;
  invertParity: boolean;
  squares: SheetSquare[];
  raisedSquares: SheetSquare[];
  /** Rectangles extruded as raised pads. Populated for both target kinds. */
  raisedRects: StlRaisedRect[];
}

export function buildSheetGeometry(spec: CheckerboardSpec, options: StlSheetOptions): SheetGeometry {
  const cols = squareColumns(spec);
  const rows = squareRows(spec);
  const patternWidthMm = boardWidthMm(spec);
  const patternHeightMm = boardHeightMm(spec);
  const squares: SheetSquare[] = [];
  const raisedSquares: SheetSquare[] = [];
  const border = Math.max(0, options.borderMm);

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const dark = isCheckerboardCellDark(col, row);
      const raised = options.invertParity ? !dark : dark;
      const square: SheetSquare = {
        col,
        row,
        xMm: border + col * spec.squareSizeMm,
        yMm: border + row * spec.squareSizeMm,
        sizeMm: spec.squareSizeMm,
        dark,
        raised,
      };
      squares.push(square);
      if (raised) raisedSquares.push(square);
    }
  }

  return {
    spec,
    squareCols: cols,
    squareRows: rows,
    patternWidthMm,
    patternHeightMm,
    borderMm: border,
    totalWidthMm: patternWidthMm + border * 2,
    totalHeightMm: patternHeightMm + border * 2,
    baseThicknessMm: options.baseThicknessMm,
    padReliefMm: options.padReliefMm,
    totalHeightWithPadsMm: options.baseThicknessMm + options.padReliefMm,
    invertParity: options.invertParity,
    squares,
    raisedSquares: raisedSquares,
    raisedRects: raisedSquares.map((square) => ({
      xMm: square.xMm,
      yMm: square.yMm,
      widthMm: square.sizeMm,
      heightMm: square.sizeMm,
    })),
  };
}


function mergeRectangles(pattern: CharucoPattern, xMm: number, yMm: number, cellMm: number): StlRaisedRect[] {
  const { columns, rows, data } = pattern;
  let active = new Map<string, { startCol: number; endCol: number; startRow: number; endRow: number }>();
  const finished: Array<{ startCol: number; endCol: number; startRow: number; endRow: number }> = [];

  const runKey = (start: number, end: number) => `${start}:${end}`;

  for (let row = 0; row < rows; row += 1) {
    const runs: Array<[number, number]> = [];
    let col = 0;
    while (col < columns) {
      if (data[row * columns + col] === 0) {
        col += 1;
        continue;
      }
      let end = col + 1;
      while (end < columns && data[row * columns + end] === 1) end += 1;
      runs.push([col, end]);
      col = end;
    }

    const next = new Map<string, { startCol: number; endCol: number; startRow: number; endRow: number }>();
    for (const [start, end] of runs) {
      const key = runKey(start, end);
      const previous = active.get(key);
      if (previous) {
        next.set(key, { ...previous, endRow: row + 1 });
        active.delete(key);
      } else {
        next.set(key, { startCol: start, endCol: end, startRow: row, endRow: row + 1 });
      }
    }
    for (const leftover of active.values()) finished.push(leftover);
    active = next;
  }
  for (const leftover of active.values()) finished.push(leftover);

  return finished
    .sort((a, b) => a.startRow - b.startRow || a.startCol - b.startCol)
    .map((rect) => ({
      xMm: xMm + rect.startCol * cellMm,
      yMm: yMm + rect.startRow * cellMm,
      widthMm: (rect.endCol - rect.startCol) * cellMm,
      heightMm: (rect.endRow - rect.startRow) * cellMm,
    }));
}

/**
 * Build STL geometry for a ChArUco target from the binary pattern rendered by
 * OpenCV. This requires markers at 75% of the square size so each AprilTag
 * module lines up exactly with the 32-cells-per-square sampling grid.
 */
export function buildCharucoSheetGeometry(
  spec: CharucoSpec,
  options: StlSheetOptions,
  pattern: CharucoPattern,
): SheetGeometry {
  if (!isCharucoStlAligned(spec)) {
    throw new Error(
      '3D printing a ChArUco plate requires markers at 75% of the square size (for example 22.5 mm markers on 30 mm squares).',
    );
  }
  const expectedColumns = spec.squaresX * pattern.cellsPerSquare;
  const expectedRows = spec.squaresY * pattern.cellsPerSquare;
  if (
    pattern.columns !== expectedColumns ||
    pattern.rows !== expectedRows ||
    pattern.data.length !== expectedColumns * expectedRows
  ) {
    throw new Error('The ChArUco pattern does not match the board geometry. Re-render the target and try again.');
  }

  const border = Math.max(0, options.borderMm);
  const patternWidthMm = spec.squaresX * spec.squareSizeMm;
  const patternHeightMm = spec.squaresY * spec.squareSizeMm;
  const cellMm = spec.squareSizeMm / pattern.cellsPerSquare;
  const raisedRects = mergeRectangles(pattern, border, border, cellMm);

  return {
    spec,
    squareCols: spec.squaresX,
    squareRows: spec.squaresY,
    patternWidthMm,
    patternHeightMm,
    borderMm: border,
    totalWidthMm: patternWidthMm + border * 2,
    totalHeightMm: patternHeightMm + border * 2,
    baseThicknessMm: options.baseThicknessMm,
    padReliefMm: options.padReliefMm,
    totalHeightWithPadsMm: options.baseThicknessMm + options.padReliefMm,
    invertParity: false,
    squares: [],
    raisedSquares: [],
    raisedRects,
  };
}

export interface BedPreset {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
}

export const PRINTER_BEDS: BedPreset[] = [
  { id: 'bambu-a1-mini', label: 'Bambu A1 mini · 180 × 180', widthMm: 180, heightMm: 180 },
  { id: 'prusa-mk4', label: 'Prusa MK4 / Bambu A1 · 250 × 210', widthMm: 250, heightMm: 210 },
  { id: 'prusa-core-one', label: 'Prusa CORE One · 250 × 220', widthMm: 250, heightMm: 220 },
  { id: 'bambu-x1-p1', label: 'Bambu X1 / P1 · 256 × 256', widthMm: 256, heightMm: 256 },
  { id: 'prusa-xl', label: 'Prusa XL / Voron 350 · 350 × 350', widthMm: 350, heightMm: 350 },
  { id: 'ender-3', label: 'Ender 3 · 220 × 220', widthMm: 220, heightMm: 220 },
];

export interface BedFit {
  fits: boolean;
  rotated: boolean;
  message: string;
}

export function checkBedFit(widthMm: number, heightMm: number, bed: { widthMm: number; heightMm: number }): BedFit {
  const pad = 4; // keep a few millimetres clear of the bed edge
  const w = widthMm + pad * 2;
  const h = heightMm + pad * 2;
  const direct = w <= bed.widthMm && h <= bed.heightMm;
  const rotated = h <= bed.widthMm && w <= bed.heightMm;
  if (direct) {
    return { fits: true, rotated: false, message: `Fits ${bed.widthMm} × ${bed.heightMm} mm with room to spare.` };
  }
  if (rotated && Math.abs(w - h) > 0.5) {
    return {
      fits: true,
      rotated: true,
      message: `Rotate the plate 90° in your slicer to fit the ${bed.widthMm} × ${bed.heightMm} mm bed.`,
    };
  }
  const need = Math.max(w - bed.widthMm, h - bed.heightMm);
  return {
    fits: false,
    rotated: false,
    message: `Too large for ${bed.widthMm} × ${bed.heightMm} mm — reduce the square size, rows/columns or border by at least ${Math.ceil(need)} mm.`,
  };
}
