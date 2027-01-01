import { DEFAULT_CHARUCO_SPEC, type TargetSpec } from '@/features/targets/target';
import type { StlSheetOptions } from '@/lib/sheets/geometry';
import type { PdfSheetOptions } from '@/lib/sheets/pdf';

export interface Preset {
  id: string;
  name: string;
  tagline: string;
  spec: TargetSpec;
  pdf: PdfSheetOptions;
  stl: StlSheetOptions;
  bedId: string;
}

export const CHECKERBOARD_PRESETS: Preset[] = [
  {
    id: 'paper',
    name: 'A4 paper starter',
    tagline: '8 × 5 corners · 20 mm · A4 landscape',
    spec: { kind: 'checkerboard', innerCols: 8, innerRows: 5, squareSizeMm: 20 },
    pdf: { paper: 'a4', orientation: 'landscape', quietBorderMm: 12 },
    stl: { borderMm: 10, baseThicknessMm: 4, padReliefMm: 0.4, invertParity: false },
    bedId: 'bambu-x1-p1',
  },
  {
    id: 'desktop',
    name: 'Large print',
    tagline: '10 × 7 corners · 20 mm · bigger beds',
    spec: { kind: 'checkerboard', innerCols: 10, innerRows: 7, squareSizeMm: 20 },
    pdf: { paper: 'a4', orientation: 'landscape', quietBorderMm: 10 },
    stl: { borderMm: 10, baseThicknessMm: 5, padReliefMm: 0.4, invertParity: false },
    bedId: 'prusa-xl',
  },
  {
    id: 'compact',
    name: 'Compact plate',
    tagline: '6 × 4 corners · 16 mm · small printers',
    spec: { kind: 'checkerboard', innerCols: 6, innerRows: 4, squareSizeMm: 16 },
    pdf: { paper: 'a4', orientation: 'portrait', quietBorderMm: 12 },
    stl: { borderMm: 8, baseThicknessMm: 3, padReliefMm: 0.4, invertParity: false },
    bedId: 'bambu-a1-mini',
  },
];

export const CHARUCO_PRESETS: Preset[] = [
  {
    id: 'charuco-a4',
    name: 'A4 ChArUco starter',
    tagline: '6 × 4 squares · 30 mm · 22.5 mm markers',
    spec: DEFAULT_CHARUCO_SPEC,
    pdf: { paper: 'a4', orientation: 'landscape', quietBorderMm: 12 },
    stl: { borderMm: 10, baseThicknessMm: 4, padReliefMm: 0.4, invertParity: false },
    bedId: 'bambu-x1-p1',
  },
  {
    id: 'charuco-large',
    name: 'Large ChArUco',
    tagline: '8 × 5 squares · 25 mm · 18.75 mm markers',
    spec: {
      kind: 'charuco',
      squaresX: 8,
      squaresY: 5,
      squareSizeMm: 25,
      markerSizeMm: 18.75,
      dictionary: 'APRILTAG_36H11',
      legacyPattern: false,
    },
    pdf: { paper: 'a4', orientation: 'landscape', quietBorderMm: 10 },
    stl: { borderMm: 10, baseThicknessMm: 5, padReliefMm: 0.4, invertParity: false },
    bedId: 'bambu-x1-p1',
  },
  {
    id: 'charuco-compact',
    name: 'Compact ChArUco',
    tagline: '5 × 4 squares · 20 mm · 15 mm markers',
    spec: {
      kind: 'charuco',
      squaresX: 5,
      squaresY: 4,
      squareSizeMm: 20,
      markerSizeMm: 15,
      dictionary: 'APRILTAG_36H11',
      legacyPattern: false,
    },
    pdf: { paper: 'a4', orientation: 'portrait', quietBorderMm: 12 },
    stl: { borderMm: 8, baseThicknessMm: 3, padReliefMm: 0.4, invertParity: false },
    bedId: 'bambu-a1-mini',
  },
];
