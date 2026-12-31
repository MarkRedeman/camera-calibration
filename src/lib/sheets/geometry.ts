import {
  boardHeightMm,
  boardWidthMm,
  isCheckerboardCellDark,
  squareColumns,
  squareRows,
} from '@/domain/target';
import type { CheckerboardSpec } from '@/domain/target';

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

export interface SheetGeometry {
  spec: CheckerboardSpec;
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
}

export function buildSheetGeometry(spec: CheckerboardSpec, options: StlSheetOptions): SheetGeometry {
  const cols = squareColumns(spec);
  const rows = squareRows(spec);
  const patternWidthMm = boardWidthMm(spec);
  const patternHeightMm = boardHeightMm(spec);
  const squares: SheetSquare[] = [];
  const border = Math.max(0, options.borderMm);

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const dark = isCheckerboardCellDark(col, row);
      const raised = options.invertParity ? !dark : dark;
      squares.push({
        col,
        row,
        xMm: border + col * spec.squareSizeMm,
        yMm: border + row * spec.squareSizeMm,
        sizeMm: spec.squareSizeMm,
        dark,
        raised,
      });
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
    raisedSquares: squares.filter((square) => square.raised),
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
      message: `Fits ${bed.widthMm} × ${bed.heightMm} mm when rotated 90° (the STL is in landscape; rotate it in your slicer).`,
    };
  }
  const need = Math.max(w - bed.widthMm, h - bed.heightMm);
  return {
    fits: false,
    rotated: false,
    message: `Too large for ${bed.widthMm} × ${bed.heightMm} mm — reduce the square size, corners or border by at least ${Math.ceil(need)} mm.`,
  };
}
