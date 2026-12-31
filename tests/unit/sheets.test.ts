import { describe, expect, test } from '@rstest/core';
import { PDFDocument } from 'pdf-lib';
import {
  PRINTER_BEDS,
  buildSheetGeometry,
  checkBedFit,
} from '@/lib/sheets/geometry';
import { DEFAULT_STL_OPTIONS } from '@/lib/sheets/geometry';
import { encodeBinaryStl, buildStlTriangles, generateSheetStl } from '@/lib/sheets/stl';
import { parseBinaryStl, verifyClosedMesh } from '@/lib/sheets/export';
import {
  DEFAULT_PDF_OPTIONS,
  describePdfFit,
  generateSheetPdf,
  pageSizeMm,
  pdfFileName,
} from '@/lib/sheets/pdf';

const SPEC = { kind: 'checkerboard' as const, innerCols: 8, innerRows: 5, squareSizeMm: 20 };

describe('sheet geometry', () => {
  test('geometry derives squares, border and raised pads', () => {
    const geometry = buildSheetGeometry(SPEC, { ...DEFAULT_STL_OPTIONS, borderMm: 10, baseThicknessMm: 4, padReliefMm: 0.4 });
    expect(geometry.squareCols).toBe(9);
    expect(geometry.squareRows).toBe(6);
    expect(geometry.patternWidthMm).toBe(180);
    expect(geometry.patternHeightMm).toBe(120);
    expect(geometry.totalWidthMm).toBe(200);
    expect(geometry.totalHeightMm).toBe(140);
    expect(geometry.totalHeightWithPadsMm).toBe(4.4);
    expect(geometry.squares).toHaveLength(54);
    expect(geometry.raisedSquares).toHaveLength(27);
    expect(geometry.squares[0]).toMatchObject({ col: 0, row: 0, dark: false, raised: false, xMm: 10, yMm: 10 });
    expect(geometry.squares[1]).toMatchObject({ col: 1, row: 0, dark: true, raised: true, xMm: 30, yMm: 10 });
  });

  test('inverting parity raises the light squares instead', () => {
    const geometry = buildSheetGeometry(SPEC, { ...DEFAULT_STL_OPTIONS, invertParity: true });
    expect(geometry.raisedSquares).toHaveLength(27);
    expect(geometry.squares[0]?.raised).toBe(true);
    expect(geometry.squares[1]?.raised).toBe(false);
  });

  test('printer bed fit reports fit, rotation and oversize', () => {
    const bed = { widthMm: 220, heightMm: 220 };
    expect(checkBedFit(200, 140, bed).fits).toBe(true);
    const rotated = checkBedFit(240, 160, { widthMm: 220, heightMm: 250 });
    expect(rotated).toMatchObject({ fits: true, rotated: true });
    expect(checkBedFit(300, 200, bed).fits).toBe(false);
    expect(PRINTER_BEDS.length).toBeGreaterThan(2);
  });
});

describe('binary STL generation', () => {
  test('combined STL is closed, has the right triangle count and bounds', () => {
    const geometry = buildSheetGeometry(SPEC, { ...DEFAULT_STL_OPTIONS, borderMm: 10, baseThicknessMm: 4, padReliefMm: 0.4 });
    const bytes = generateSheetStl(geometry, 'combined');
    const parsed = parseBinaryStl(bytes);
    expect(parsed.triangleCount).toBe(12 * (1 + 27));
    expect(parsed.min[0]).toBeCloseTo(0, 4);
    expect(parsed.min[1]).toBeCloseTo(0, 4);
    expect(parsed.min[2]).toBeCloseTo(0, 4);
    expect(parsed.max[0]).toBeCloseTo(200, 4);
    expect(parsed.max[1]).toBeCloseTo(140, 4);
    expect(parsed.max[2]).toBeCloseTo(4.4, 4);
    const mesh = verifyClosedMesh(parsed.triangles);
    expect(mesh.closed).toBe(true);
    expect(mesh.boundaryEdges).toBe(0);
  });

  test('base and pads parts partition the combined mesh', () => {
    const geometry = buildSheetGeometry(SPEC, DEFAULT_STL_OPTIONS);
    const base = parseBinaryStl(generateSheetStl(geometry, 'base'));
    const pads = parseBinaryStl(generateSheetStl(geometry, 'pads'));
    const combined = parseBinaryStl(generateSheetStl(geometry, 'combined'));
    expect(base.triangleCount).toBe(12);
    expect(pads.triangleCount).toBe(12 * geometry.raisedSquares.length);
    expect(base.triangleCount + pads.triangleCount).toBe(combined.triangleCount);
    expect(verifyClosedMesh(base.triangles).closed).toBe(true);
    expect(verifyClosedMesh(pads.triangles).closed).toBe(true);
    expect(base.max[2]).toBeCloseTo(geometry.baseThicknessMm, 4);
    expect(pads.min[2]).toBeCloseTo(geometry.baseThicknessMm, 4);
  });

  test('first raised pad occupies the expected flipped-y position', () => {
    const geometry = buildSheetGeometry(SPEC, { ...DEFAULT_STL_OPTIONS, borderMm: 10, baseThicknessMm: 4, padReliefMm: 0.4 });
    const triangles = buildStlTriangles(geometry, 'pads').slice(0, 12);
    const xs = triangles.flatMap((t) => [t.a.x, t.b.x, t.c.x]);
    const ys = triangles.flatMap((t) => [t.a.y, t.b.y, t.c.y]);
    // First pad in row-major order is col 1 row 0 -> x 30..50 mm, top y 10..30 mm -> flipped 110..130 mm.
    expect(Math.min(...xs)).toBeCloseTo(30, 4);
    expect(Math.min(...ys)).toBeCloseTo(110, 4);
  });

  test('STL header length is bounded and invalid buffers are rejected', () => {
    const bytes = encodeBinaryStl([], 'x'.repeat(200));
    expect(bytes.length).toBe(84);
    expect(() => parseBinaryStl(new Uint8Array(10))).toThrow();
  });
});

describe('printable PDF sheet', () => {
  test('A4 starter fits and generates a one-page vector PDF at the right size', async () => {
    const options = { ...DEFAULT_PDF_OPTIONS, paper: 'a4' as const, orientation: 'landscape' as const, quietBorderMm: 12 };
    expect(describePdfFit(SPEC, options).fits).toBe(true);
    const bytes = await generateSheetPdf(SPEC, options);
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-');
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    const page = pdf.getPage(0);
    const expected = pageSizeMm('a4', 'landscape');
    expect(page.getWidth()).toBeCloseTo((expected.width * 72) / 25.4, 1);
    expect(page.getHeight()).toBeCloseTo((expected.height * 72) / 25.4, 1);
    expect(pdfFileName(SPEC, options)).toBe('checkerboard_8x5_20mm_a4_landscape.pdf');
  });

  test('oversized boards are rejected with a helpful message', async () => {
    const tooBig = { kind: 'checkerboard' as const, innerCols: 12, innerRows: 8, squareSizeMm: 30 };
    const options = { ...DEFAULT_PDF_OPTIONS, paper: 'a4' as const, orientation: 'landscape' as const, quietBorderMm: 12 };
    const fit = describePdfFit(tooBig, options);
    expect(fit.fits).toBe(false);
    expect(fit.message).toContain('Does not fit');
    await expect(generateSheetPdf(tooBig, options)).rejects.toThrow(/Does not fit/);
  });
});
