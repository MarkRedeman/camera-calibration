import { isCheckerboardCellDark } from '@/domain/target';
import { squareColumns, squareRows } from '@/domain/target';
import type { CheckerboardSpec } from '@/domain/target';
import type { SheetGeometry, StlSheetOptions } from '@/lib/sheets/geometry';
import { buildSheetGeometry } from '@/lib/sheets/geometry';
import type { PdfSheetOptions } from '@/lib/sheets/pdf';
import { PAPER_SIZES_MM, pageSizeMm } from '@/lib/sheets/pdf';
import { boardHeightMm, boardWidthMm } from '@/domain/target';

function PatternSquares({ spec }: { spec: CheckerboardSpec }) {
  const cols = squareColumns(spec);
  const rows = squareRows(spec);
  return (
    <div
      className="grid h-full w-full overflow-hidden rounded-[2px]"
      style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}
      aria-hidden
    >
      {Array.from({ length: cols * rows }, (_, index) => {
        const col = index % cols;
        const row = Math.floor(index / cols);
        return (
          <div
            key={index}
            style={{ backgroundColor: isCheckerboardCellDark(col, row) ? '#0a0a0c' : '#f7f7f4' }}
          />
        );
      })}
    </div>
  );
}

export function PdfPagePreview({ spec, options }: { spec: CheckerboardSpec; options: PdfSheetOptions }) {
  const page = pageSizeMm(options.paper, options.orientation);
  const boardW = boardWidthMm(spec);
  const boardH = boardHeightMm(spec);
  const quiet = Math.max(0, options.quietBorderMm);
  const widthPct = (boardW / page.width) * 100;
  const heightPct = (boardH / page.height) * 100;
  const aspect = page.width / page.height;

  return (
    <div className="flex justify-center rounded-lg border border-signal-300/15 blueprint-well p-5 sm:p-8">
      <div
        className="relative w-full max-w-[min(100%,34rem)] overflow-hidden rounded-md bg-white shadow-[0_30px_70px_-25px_rgba(0,0,0,0.9)] ring-1 ring-black/20"
        style={{ aspectRatio: `${aspect}` }}
        role="img"
        aria-label={`Preview of a ${PAPER_SIZES_MM[options.paper].label} ${options.orientation} sheet with a ${spec.innerCols} by ${spec.innerRows} checkerboard`}
      >
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[54%] shadow-[0_0_0_1px_rgba(0,0,0,0.08)]"
          style={{ width: `${widthPct}%`, height: `${heightPct}%` }}
        >
          <PatternSquares spec={spec} />
        </div>
        <div className="absolute bottom-[4%] left-[6%] right-[6%]">
          <div className="flex items-center gap-2">
            <div className="h-[3px] flex-1 bg-neutral-900" />
            <span className="text-[0.5rem] font-semibold tracking-wide text-neutral-600">100 mm scale bar</span>
          </div>
          <div className="mt-1.5 h-[3px] w-2/3 rounded-full bg-neutral-300" />
          <div className="mt-1 h-[3px] w-1/2 rounded-full bg-neutral-200" />
        </div>
        <div className="absolute inset-0 ring-1 ring-inset ring-black/5" />
        <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 text-[0.65rem] text-mist-500">
          {quiet} mm quiet border
        </div>
      </div>
    </div>
  );
}

export function StlPlatePreview({
  spec,
  options,
}: {
  spec: CheckerboardSpec;
  options: StlSheetOptions;
}) {
  const geometry: SheetGeometry = buildSheetGeometry(spec, options);
  const cols = geometry.squareCols;
  const rows = geometry.squareRows;
  const borderXPct = (geometry.borderMm / geometry.totalWidthMm) * 100;
  const borderYPct = (geometry.borderMm / geometry.totalHeightMm) * 100;
  const light = options.invertParity ? '#1d1f22' : '#e8e8e3';
  const dark = options.invertParity ? '#f1f1ec' : '#17191c';
  const baseColor = options.invertParity ? '#0f1114' : '#d7d7d0';

  return (
    <div className="flex items-center justify-center rounded-lg border border-signal-300/15 blueprint-well p-5 sm:p-8">
      <div className="relative w-full max-w-[min(100%,34rem)]">
        <div
          className="absolute -bottom-3 left-1/2 h-8 w-[94%] -translate-x-1/2 rounded-[50%] bg-ink-950/65 blur-xl"
          aria-hidden
        />
        <div
          className="relative w-full overflow-hidden rounded-[6px] shadow-[0_22px_40px_-18px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.18)]"
          style={{
            aspectRatio: `${geometry.totalWidthMm} / ${geometry.totalHeightMm}`,
            background: baseColor,
            boxShadow: `0 6px 0 0 ${options.invertParity ? '#07090b' : '#b4b4ad'}, 0 26px 38px -18px rgba(0,0,0,0.85)`,
          }}
          role="img"
          aria-label={`3D plate preview, ${geometry.totalWidthMm} by ${geometry.totalHeightMm} millimetres with a raised checkerboard`}
        >
          <div
            className="absolute grid"
            style={{
              left: `${borderXPct}%`,
              right: `${borderXPct}%`,
              top: `${borderYPct}%`,
              bottom: `${borderYPct}%`,
              gridTemplateColumns: `repeat(${cols}, 1fr)`,
              gridTemplateRows: `repeat(${rows}, 1fr)`,
            }}
          >
            {Array.from({ length: cols * rows }, (_, index) => {
              const col = index % cols;
              const row = Math.floor(index / cols);
              const isDark = isCheckerboardCellDark(col, row);
              const raised = options.invertParity ? !isDark : isDark;
              return (
                <div
                  key={index}
                  style={{
                    backgroundColor: isDark ? dark : light,
                    boxShadow: raised
                      ? `inset 0 1px 0 rgba(255,255,255,${isDark ? '0.10' : '0.35'}), 0 1.5px 0 rgba(0,0,0,${isDark ? '0.45' : '0.16'})`
                      : undefined,
                  }}
                />
              );
            })}
          </div>
          <div className="pointer-events-none absolute inset-0 rounded-[6px] ring-1 ring-inset ring-white/10" />
          <div
            className="pointer-events-none absolute left-0 top-0 h-full w-2 rounded-l-[6px] bg-gradient-to-r from-white/14 to-transparent"
            aria-hidden
          />
        </div>
      </div>
    </div>
  );
}
