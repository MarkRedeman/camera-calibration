import { DEFAULT_STL_OPTIONS, PRINTER_BEDS } from '@/lib/sheets/geometry';
import { DEFAULT_PDF_OPTIONS } from '@/lib/sheets/pdf';
import { targetDetectionKey, validateTargetSpec, type SavedTarget, type SheetOptions, type TargetSpec } from './target';

export const DEFAULT_SHEET_OPTIONS: SheetOptions = {
  pdf: DEFAULT_PDF_OPTIONS,
  stl: DEFAULT_STL_OPTIONS,
  printMode: 'paper',
  bedId: 'bambu-x1-p1',
};

function inRange(value: number, min: number, max: number) {
  return Number.isFinite(value) && value >= min && value <= max;
}

export function validSheetOptions(value: unknown): value is SheetOptions {
  if (!value || typeof value !== 'object') return false;
  const { printMode, bedId, pdf, stl } = value as Partial<SheetOptions>;
  return (printMode === 'paper' || printMode === 'plate') && PRINTER_BEDS.some((bed) => bed.id === bedId) &&
    !!pdf && (pdf.paper === 'a4' || pdf.paper === 'letter') &&
    (pdf.orientation === 'landscape' || pdf.orientation === 'portrait') && inRange(pdf.quietBorderMm, 5, 40) &&
    !!stl && inRange(stl.borderMm, 5, 40) && inRange(stl.baseThicknessMm, 2, 10) &&
    inRange(stl.padReliefMm, 0.2, 1.2) && typeof stl.invertParity === 'boolean';
}

export function validBoard(value: unknown): value is SavedTarget {
  if (!validSheetOptions(value)) return false;
  const { spec, name, id } = value as SavedTarget;
  return typeof id === 'string' && !!id && typeof name === 'string' && !!name.trim() &&
    (spec?.kind === 'checkerboard' || spec?.kind === 'charuco') && validateTargetSpec(spec).length === 0;
}

export function matchesBoard(board: SavedTarget, spec: TargetSpec, options: SheetOptions) {
  return targetDetectionKey(board.spec) === targetDetectionKey(spec) && board.spec.squareSizeMm === spec.squareSizeMm &&
    board.printMode === options.printMode && board.bedId === options.bedId &&
    board.pdf.paper === options.pdf.paper && board.pdf.orientation === options.pdf.orientation &&
    board.pdf.quietBorderMm === options.pdf.quietBorderMm && board.stl.borderMm === options.stl.borderMm &&
    board.stl.padReliefMm === options.stl.padReliefMm && board.stl.baseThicknessMm === options.stl.baseThicknessMm &&
    board.stl.invertParity === options.stl.invertParity;
}
