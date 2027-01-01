import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { boardHeightMm, boardWidthMm, isCharuco, isCheckerboardCellDark, squareColumns, squareRows } from '@/features/targets/target';
import type { TargetSpec } from '@/features/targets/target';

export type PaperId = 'a4' | 'letter';
export type PaperOrientation = 'portrait' | 'landscape';

export interface PdfSheetOptions {
  paper: PaperId;
  orientation: PaperOrientation;
  /** Minimum clear space around the pattern, in millimetres. */
  quietBorderMm: number;
}

export const DEFAULT_PDF_OPTIONS: PdfSheetOptions = {
  paper: 'a4',
  orientation: 'landscape',
  quietBorderMm: 12,
};

export const PAPER_SIZES_MM: Record<PaperId, { width: number; height: number; label: string }> = {
  a4: { width: 210, height: 297, label: 'A4' },
  letter: { width: 215.9, height: 279.4, label: 'US Letter' },
};

const PT_PER_MM = 72 / 25.4;
const mm = (value: number) => value * PT_PER_MM;

export function pageSizeMm(paper: PaperId, orientation: PaperOrientation): { width: number; height: number } {
  const size = PAPER_SIZES_MM[paper];
  return orientation === 'portrait'
    ? { width: size.width, height: size.height }
    : { width: size.height, height: size.width };
}

/** Space below the board reserved for the 100 mm ruler and captions. */
const FOOTER_MM = 28;
const PAGE_EDGE_MM = 9;

export function describePdfFit(spec: TargetSpec, options: PdfSheetOptions): { fits: boolean; message: string } {
  const page = pageSizeMm(options.paper, options.orientation);
  const boardW = boardWidthMm(spec);
  const boardH = boardHeightMm(spec);
  const quiet = Math.max(0, options.quietBorderMm);
  const needW = boardW + quiet * 2;
  const needH = boardH + quiet * 2 + FOOTER_MM;
  const fits = needW <= page.width - PAGE_EDGE_MM * 2 && needH <= page.height - PAGE_EDGE_MM * 2;
  if (fits) {
    return {
      fits: true,
      message: `${boardW} × ${boardH} mm pattern fits on ${PAPER_SIZES_MM[options.paper].label} ${options.orientation}.`,
    };
  }
  const shortfall = Math.max(
    needW - (page.width - PAGE_EDGE_MM * 2),
    needH - (page.height - PAGE_EDGE_MM * 2),
  );
  return {
    fits: false,
    message: `Does not fit on ${PAPER_SIZES_MM[options.paper].label} ${options.orientation} as configured (short by ${Math.max(1, Math.ceil(shortfall))} mm). Try landscape, a smaller square size, or fewer squares.`,
  };
}

export function pdfFileName(spec: TargetSpec, options: PdfSheetOptions): string {
  if (isCharuco(spec)) {
    return `charuco_${spec.squaresX}x${spec.squaresY}_${spec.squareSizeMm}mm_${options.paper}_${options.orientation}.pdf`;
  }
  return `checkerboard_${spec.innerCols}x${spec.innerRows}_${spec.squareSizeMm}mm_${options.paper}_${options.orientation}.pdf`;
}

/**
 * Build a vector PDF calibration sheet in millimetres. The board is printed
 * at its true physical size (100% / actual size), with a 100 mm ruler so the
 * print can be verified before calibration.
 */
export async function generateSheetPdf(
  spec: TargetSpec,
  options: PdfSheetOptions,
  charucoPngBytes?: Uint8Array,
): Promise<Uint8Array> {
  const fit = describePdfFit(spec, options);
  if (!fit.fits) throw new Error(fit.message);

  const page = pageSizeMm(options.paper, options.orientation);
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pageRef = pdf.addPage([mm(page.width), mm(page.height)]);
  pdf.setTitle(
    isCharuco(spec)
      ? `ChArUco ${spec.squaresX}x${spec.squaresY} - ${spec.squareSizeMm} mm squares - AprilTag 36h11`
      : `Checkerboard ${spec.innerCols}x${spec.innerRows} - ${spec.squareSizeMm} mm squares`,
  );
  pdf.setCreator('Camera Calibration Lab');
  pdf.setSubject(`Printable ${isCharuco(spec) ? 'ChArUco' : 'checkerboard'} calibration target`);

  const boardW = boardWidthMm(spec);
  const boardH = boardHeightMm(spec);
  const quiet = Math.max(0, options.quietBorderMm);
  const footerAndQuiet = FOOTER_MM + quiet * 2;
  const boardX = (page.width - boardW) / 2;
  // Centre the board + footer block vertically with a little more weight on top.
  const topSpace = Math.max(quiet, (page.height - boardH - footerAndQuiet) / 2 + quiet);
  const boardTop = topSpace + quiet;
  const boardBottom = boardTop + boardH;
  const yPdf = (topMm: number) => mm(page.height - topMm);

  const ink = rgb(0.035, 0.035, 0.04);
  const paper = rgb(1, 1, 1);
  const muted = rgb(0.32, 0.35, 0.38);

  // Full-page white background. Keeps the quiet border white even if a PDF
  // viewer renders pages with a grey backdrop.
  pageRef.drawRectangle({ x: 0, y: 0, width: mm(page.width), height: mm(page.height), color: paper });

  // Pattern. Checkerboards are vector squares; ChArUco boards use the PNG
  // rasterised by OpenCV so every AprilTag marker has the exact dictionary bits.
  const cols = squareColumns(spec);
  const rows = squareRows(spec);
  if (isCharuco(spec)) {
    if (!charucoPngBytes) {
      throw new Error('A ChArUco PDF needs the rendered board image from the OpenCV worker.');
    }
    const patternImage = await pdf.embedPng(charucoPngBytes);
    pageRef.drawImage(patternImage, {
      x: mm(boardX),
      y: yPdf(boardBottom),
      width: mm(boardW),
      height: mm(boardH),
    });
  } else {
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if (!isCheckerboardCellDark(col, row)) continue;
        const x = boardX + col * spec.squareSizeMm;
        const top = boardTop + row * spec.squareSizeMm;
        pageRef.drawRectangle({
          x: mm(x),
          y: yPdf(top + spec.squareSizeMm),
          width: mm(spec.squareSizeMm),
          height: mm(spec.squareSizeMm),
          color: ink,
        });
      }
    }
  }

  // Thin crop outline around the pattern helps verify printed dimensions.
  pageRef.drawRectangle({
    x: mm(boardX),
    y: yPdf(boardBottom),
    width: mm(boardW),
    height: mm(boardH),
    borderColor: rgb(0.82, 0.84, 0.86),
    borderWidth: 0.4,
  });

  // Ruler and captions beneath the board.
  const footerTop = boardBottom + 7;
  const rulerLeft = boardX;
  const rulerTop = footerTop + 1.5;
  pageRef.drawLine({
    start: { x: mm(rulerLeft), y: yPdf(rulerTop) },
    end: { x: mm(rulerLeft + 100), y: yPdf(rulerTop) },
    thickness: 0.9,
    color: ink,
  });
  for (let mark = 0; mark <= 10; mark += 1) {
    const tick = mark % 5 === 0 ? 3.2 : 1.8;
    pageRef.drawLine({
      start: { x: mm(rulerLeft + mark * 10), y: yPdf(rulerTop) },
      end: { x: mm(rulerLeft + mark * 10), y: yPdf(rulerTop - tick) },
      thickness: 0.6,
      color: ink,
    });
    if (mark % 5 === 0) {
      const label = mark === 10 ? '100 mm' : `${mark * 10}`;
      pageRef.drawText(label, {
        x: mm(rulerLeft + mark * 10) - (mark === 10 ? mm(9) : mm(1.5)),
        y: yPdf(rulerTop + 4.2),
        size: 7,
        font,
        color: ink,
      });
    }
  }
  pageRef.drawText('Scale check: measure this bar. It must be exactly 100 mm.', {
    x: mm(rulerLeft + 112),
    y: yPdf(rulerTop - 0.6),
    size: 7.5,
    font: bold,
    color: ink,
  });
  pageRef.drawText('Print at 100% / Actual size. Disable Fit to page in the print dialog.', {
    x: mm(rulerLeft + 112),
    y: yPdf(rulerTop + 4),
    size: 7,
    font,
    color: muted,
  });

  const caption = isCharuco(spec)
    ? `${spec.squaresX} x ${spec.squaresY} squares  |  ${spec.squareSizeMm} mm squares  |  ${spec.markerSizeMm} mm markers  |  AprilTag 36h11  |  pattern ${boardW} x ${boardH} mm`
    : `${spec.innerCols} x ${spec.innerRows} inner corners  |  ${spec.squareSizeMm} mm squares  |  ${cols} x ${rows} squares  |  pattern ${boardW} x ${boardH} mm`;
  pageRef.drawText(caption, {
    x: mm(boardX),
    y: yPdf(footerTop + 16.5),
    size: 8.5,
    font: bold,
    color: ink,
  });
  pageRef.drawText(
    `Quiet border on paper: ${quiet} mm. Camera Calibration Lab - ${isCharuco(spec) ? 'ChArUco calibration target' : 'checkerboard calibration target'}`,
    {
      x: mm(boardX),
      y: yPdf(footerTop + 21.5),
      size: 7,
      font,
      color: muted,
    },
  );

  // Add a bottom-right corner registration mark to make orientation obvious.
  const cornerLabel = isCharuco(spec)
    ? `${spec.squaresX}×${spec.squaresY} ChArUco`
    : `${spec.innerCols}×${spec.innerRows}`;
  const cornerText = `${PAPER_SIZES_MM[options.paper].label} ${options.orientation} · ${cornerLabel}`;
  pageRef.drawText(cornerText, {
    x: mm(page.width - PAGE_EDGE_MM) - font.widthOfTextAtSize(cornerText, 7),
    y: mm(PAGE_EDGE_MM - 3),
    size: 7,
    font,
    color: muted,
  });

  return pdf.save();
}
