import { describe, expect, test } from '@rstest/core';
import { PDFDocument } from 'pdf-lib';
import {
  CHARUCO_STL_MARKER_RATIO,
  DEFAULT_CHARUCO_SPEC,
  innerCornerCount,
  isCharucoStlAligned,
  targetDetectionKey,
  targetLabel,
  targetSummary,
  targetsShareDetections,
  validateTargetSpec,
  type CharucoSpec,
} from '@/features/targets/target';
import { DEFAULT_STL_OPTIONS, buildCharucoSheetGeometry } from '@/lib/sheets/geometry';
import { buildStlTriangles, generateSheetStl, stlFileName } from '@/lib/sheets/stl';
import { parseBinaryStl } from '@/lib/sheets/export';
import { DEFAULT_PDF_OPTIONS, describePdfFit, generateSheetPdf, pdfFileName } from '@/lib/sheets/pdf';
import { summarizePoses } from '@/features/capture/pose';
import { makeImage } from './helpers';

const TINY_PNG = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  ),
);

const SMALL_SPEC: CharucoSpec = {
  kind: 'charuco',
  squaresX: 2,
  squaresY: 2,
  squareSizeMm: 20,
  markerSizeMm: 15,
  dictionary: 'APRILTAG_36H11',
  legacyPattern: false,
};

describe('ChArUco target domain', () => {
  test('default ChArUco starter is valid and fits A4 landscape', () => {
    expect(validateTargetSpec(DEFAULT_CHARUCO_SPEC)).toEqual([]);
    expect(innerCornerCount(DEFAULT_CHARUCO_SPEC)).toBe(15);
    expect(isCharucoStlAligned(DEFAULT_CHARUCO_SPEC)).toBe(true);
    expect(DEFAULT_CHARUCO_SPEC.markerSizeMm / DEFAULT_CHARUCO_SPEC.squareSizeMm).toBe(CHARUCO_STL_MARKER_RATIO);
    expect(targetLabel(DEFAULT_CHARUCO_SPEC)).toContain('6 × 4 squares');
    expect(targetLabel(DEFAULT_CHARUCO_SPEC)).toContain('AprilTag 36h11');
    expect(targetSummary(DEFAULT_CHARUCO_SPEC)).toMatchObject({
      primary: '6 × 4 squares',
      secondary: '30 mm squares · 22.5 mm markers',
      corners: 'up to 15 corners per view',
    });
    expect(describePdfFit(DEFAULT_CHARUCO_SPEC, DEFAULT_PDF_OPTIONS).fits).toBe(true);
    expect(pdfFileName(DEFAULT_CHARUCO_SPEC, DEFAULT_PDF_OPTIONS)).toBe(
      'charuco_6x4_30mm_a4_landscape.pdf',
    );
    expect(stlFileName(DEFAULT_CHARUCO_SPEC, 'combined')).toBe('charuco_6x4_30mm_22.5mm.stl');
    expect(stlFileName(DEFAULT_CHARUCO_SPEC, 'pads')).toBe('charuco_6x4_30mm_22.5mm_pads.stl');
  });

  test('validates marker and board geometry', () => {
    expect(validateTargetSpec({ ...DEFAULT_CHARUCO_SPEC, markerSizeMm: 30 }).length).toBeGreaterThan(0);
    expect(validateTargetSpec({ ...DEFAULT_CHARUCO_SPEC, markerSizeMm: 0 })).toHaveLength(1);
    expect(validateTargetSpec({ ...DEFAULT_CHARUCO_SPEC, markerSizeMm: 3 }).length).toBeGreaterThan(0);
    expect(validateTargetSpec({ ...DEFAULT_CHARUCO_SPEC, squaresX: 2 }).length).toBeGreaterThan(0);
    expect(validateTargetSpec({ ...DEFAULT_CHARUCO_SPEC, squareSizeMm: 200 }).length).toBeGreaterThan(0);
    expect(validateTargetSpec({ ...DEFAULT_CHARUCO_SPEC, squaresX: 6, squaresY: 4 })).toEqual([]);
    const odd = { ...DEFAULT_CHARUCO_SPEC, squaresX: 5, squaresY: 5 };
    expect(validateTargetSpec(odd)).toEqual([]);
  });

  test('detection sharing ignores checkerboard square size but not ChArUco geometry', () => {
    const checkerA = { kind: 'checkerboard' as const, innerCols: 8, innerRows: 5, squareSizeMm: 20 };
    const checkerB = { ...checkerA, squareSizeMm: 25 };
    const checkerC = { ...checkerA, innerCols: 9 };
    expect(targetsShareDetections(checkerA, checkerB)).toBe(true);
    expect(targetsShareDetections(checkerA, checkerC)).toBe(false);
    expect(targetsShareDetections(DEFAULT_CHARUCO_SPEC, { ...DEFAULT_CHARUCO_SPEC, markerSizeMm: 20 })).toBe(false);
    expect(targetsShareDetections(DEFAULT_CHARUCO_SPEC, { ...DEFAULT_CHARUCO_SPEC, squaresX: 7 })).toBe(false);
    expect(targetDetectionKey(DEFAULT_CHARUCO_SPEC)).toContain('APRILTAG_36H11');
  });

  test('STL alignment only accepts 75% markers', () => {
    expect(isCharucoStlAligned(DEFAULT_CHARUCO_SPEC)).toBe(true);
    expect(isCharucoStlAligned({ ...DEFAULT_CHARUCO_SPEC, markerSizeMm: 24 })).toBe(false);
    expect(isCharucoStlAligned({ ...DEFAULT_CHARUCO_SPEC, markerSizeMm: 22.56 })).toBe(true);
  });
});

describe('ChArUco STL geometry', () => {
  // 2x2 squares, 2 cells per square, 4x4 pattern. Merge runs vertically.
  const pattern = {
    cellsPerSquare: 2,
    columns: 4,
    rows: 4,
    data: Uint8Array.from([
      1, 1, 0, 0,
      1, 1, 1, 0,
      0, 0, 1, 0,
      0, 0, 1, 0,
    ]),
  };
  const options = { ...DEFAULT_STL_OPTIONS, borderMm: 10, baseThicknessMm: 4, padReliefMm: 0.4, invertParity: false };

  test('merges contiguous dark cells into exact raised rectangles', () => {
    const geometry = buildCharucoSheetGeometry(SMALL_SPEC, options, pattern);
    expect(geometry.totalWidthMm).toBe(60);
    expect(geometry.totalHeightMm).toBe(60);
    expect(geometry.squares).toEqual([]);
    expect(geometry.raisedRects).toEqual([
      { xMm: 10, yMm: 10, widthMm: 20, heightMm: 10 },
      { xMm: 10, yMm: 20, widthMm: 30, heightMm: 10 },
      { xMm: 30, yMm: 30, widthMm: 10, heightMm: 20 },
    ]);
    const area = geometry.raisedRects.reduce((sum, rect) => sum + rect.widthMm * rect.heightMm, 0);
    expect(area).toBe(700); // seven 10 x 10 mm dark cells
  });

  test('produces STL parts with the expected solids and bounds', () => {
    const geometry = buildCharucoSheetGeometry(SMALL_SPEC, options, pattern);
    const combined = parseBinaryStl(generateSheetStl(geometry, 'combined'));
    const base = parseBinaryStl(generateSheetStl(geometry, 'base'));
    const pads = parseBinaryStl(generateSheetStl(geometry, 'pads'));
    expect(base.triangleCount).toBe(12);
    expect(pads.triangleCount).toBe(12 * 3);
    expect(combined.triangleCount).toBe(12 * 4);
    expect(combined.max[0]).toBeCloseTo(60, 4);
    expect(combined.max[1]).toBeCloseTo(60, 4);
    expect(combined.max[2]).toBeCloseTo(4.4, 4);
    expect(buildStlTriangles(geometry, 'pads')).toHaveLength(36);
  });

  test('rejects wrong pattern dimensions, unsupported ratios and mismatched cell counts', () => {
    const oneCellPattern = { cellsPerSquare: 2, columns: 2, rows: 2, data: Uint8Array.from([1, 0, 0, 1]) };
    expect(() => buildCharucoSheetGeometry(SMALL_SPEC, options, oneCellPattern)).toThrow(/does not match/);
    expect(() =>
      buildCharucoSheetGeometry({ ...SMALL_SPEC, markerSizeMm: 16 }, options, pattern),
    ).toThrow(/75% of the square/);
  });
});

describe('ChArUco PDF', () => {
  test('needs the rendered pattern image and embeds it when supplied', async () => {
    const options = { ...DEFAULT_PDF_OPTIONS };
    await expect(generateSheetPdf(DEFAULT_CHARUCO_SPEC, options)).rejects.toThrow(/rendered board image/);
    const bytes = await generateSheetPdf(DEFAULT_CHARUCO_SPEC, options, TINY_PNG);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getTitle()).toContain('ChArUco 6x4');
    expect(pdf.getSubject()).toContain('ChArUco');
  });
});

describe('ChArUco capture pose summary', () => {
  test('uses spread and orientation of detected corners without checkerboard fields', () => {
    const corners = [300, 300, 500, 373, 700, 446, 900, 519, 400, 450, 800, 600];
    const image = makeImage({
      workingWidth: 1600,
      workingHeight: 1200,
      detection: { corners, ids: [0, 1, 2, 3, 4, 5], cornerCount: 6 },
    });
    const summary = summarizePoses([image], DEFAULT_CHARUCO_SPEC);
    expect(summary.rotated).toBe(1);
    expect(summary.tiltedLeft + summary.tiltedRight + summary.tiltedUp + summary.tiltedDown).toBe(0);
  });
});
