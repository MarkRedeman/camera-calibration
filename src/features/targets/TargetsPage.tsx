import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  Check,
  Download,
  FileText,
  Info,
  Printer,
  Ruler,
} from 'lucide-react';
import { Alert, Badge, Button, Panel, SectionHeading } from '@/components/ui/primitives';
import { Checkbox, NumberField, SelectField } from '@/components/ui/forms';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useWorkspace } from '@/app/WorkspaceContext';
import { useVisionEngine } from '@/lib/opencv/useVisionEngine';
import {
  boardHeightMm,
  boardWidthMm,
  CHARUCO_STL_MARKER_RATIO,
  DEFAULT_CHARUCO_SPEC,
  innerCornerCount,
  isCharuco,
  isCharucoStlAligned,
  isCheckerboard,
  squareColumns,
  squareRows,
  targetDetectionKey,
  targetLabel,
  targetsShareDetections,
  validateTargetSpec,
  type CharucoSpec,
  type CheckerboardSpec,
  type TargetSpec,
} from '@/domain/target';
import type { CharucoPattern } from '@/domain/engine';
import {
  DEFAULT_STL_OPTIONS,
  PRINTER_BEDS,
  buildCharucoSheetGeometry,
  buildSheetGeometry,
  checkBedFit,
  type SheetGeometry,
  type StlSheetOptions,
} from '@/lib/sheets/geometry';
import {
  DEFAULT_PDF_OPTIONS,
  describePdfFit,
  generateSheetPdf,
  pdfFileName,
  type PaperId,
  type PaperOrientation,
  type PdfSheetOptions,
} from '@/lib/sheets/pdf';
import { generateSheetStl, stlFileName, type StlPart } from '@/lib/sheets/stl';
import { generatePrusaSlicer3mf, prusaSlicer3mfFileName } from '@/lib/sheets/prusa3mf';
import { downloadBytes } from '@/lib/download';
import { PdfPagePreview, StlPlatePreview } from './SheetPreview';

function saveFile(bytes: Uint8Array, filename: string, mime: string, action: () => void) {
  downloadBytes(bytes, filename, mime);
  action();
}

function addMillimetres(spec: TargetSpec, squareSizeMm: number): TargetSpec {
  if (isCheckerboard(spec)) return { ...spec, squareSizeMm };
  const ratio = spec.markerSizeMm / spec.squareSizeMm;
  return { ...spec, squareSizeMm, markerSizeMm: Number((squareSizeMm * ratio).toFixed(3)) };
}

interface Preset {
  id: string;
  name: string;
  tagline: string;
  spec: TargetSpec;
  pdf: PdfSheetOptions;
  stl: StlSheetOptions;
  bedId: string;
}

const CHECKERBOARD_PRESETS: Preset[] = [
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

const CHARUCO_PRESETS: Preset[] = [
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

interface RenderedPreview {
  spec: CharucoSpec;
  url: string;
  pattern: CharucoPattern;
  width: number;
  height: number;
}

interface PendingChange {
  spec: TargetSpec;
  pdf?: PdfSheetOptions;
  stl?: StlSheetOptions;
  bedId?: string;
  name?: string;
}

type PrintMode = 'paper' | 'plate';

export function TargetsPage() {
  const { workspace, dispatch } = useWorkspace();
  const engine = useVisionEngine();
  const spec = workspace.targetSpec;
  const charuco = isCharuco(spec);
  const specErrors = useMemo(() => validateTargetSpec(spec), [spec]);

  const [pdfOptions, setPdfOptions] = useState<PdfSheetOptions>(DEFAULT_PDF_OPTIONS);
  const [stlOptions, setStlOptions] = useState<StlSheetOptions>(DEFAULT_STL_OPTIONS);
  const [printMode, setPrintMode] = useState<PrintMode>('paper');
  const [bedId, setBedId] = useState(PRINTER_BEDS.find((bed) => bed.id === 'bambu-x1-p1')?.id ?? PRINTER_BEDS[0]!.id);
  const [pendingChange, setPendingChange] = useState<PendingChange | null>(null);
  const [busy, setBusy] = useState<'pdf' | StlPart | '3mf' | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [preview, setPreview] = useState<RenderedPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Render the ChArUco pattern whenever the board geometry or engine changes.
  useEffect(() => {
    if (!isCharuco(spec) || engine.state.status !== 'ready') {
      setPreview((previous) => {
        if (previous) URL.revokeObjectURL(previous.url);
        return null;
      });
      setPreviewError(null);
      return;
    }
    let cancelled = false;
    setPreviewError(null);
    void engine.client
      .renderCharucoSheet({ target: spec, pixelsPerSquare: 128 })
      .then((rendered) => {
        if (cancelled) return;
        const url = URL.createObjectURL(rendered.blob);
        setPreview((previous) => {
          if (previous) URL.revokeObjectURL(previous.url);
          return { spec, url, pattern: rendered.pattern, width: rendered.width, height: rendered.height };
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setPreviewError(error instanceof Error ? error.message : 'The ChArUco board could not be rendered.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [engine.client, engine.state.status, spec]);

  useEffect(() => {
    return () => {
      setPreview((previous) => {
        if (previous) URL.revokeObjectURL(previous.url);
        return null;
      });
    };
  }, []);

  const activePreview =
    charuco && preview && targetDetectionKey(preview.spec) === targetDetectionKey(spec) ? preview : null;

  const effectiveStlOptions: StlSheetOptions = charuco ? { ...stlOptions, invertParity: false } : stlOptions;
  const geometry: SheetGeometry | null = useMemo(() => {
    if (isCheckerboard(spec)) return buildSheetGeometry(spec, stlOptions);
    if (!isCharucoStlAligned(spec) || !activePreview) return null;
    try {
      return buildCharucoSheetGeometry(spec, { ...stlOptions, invertParity: false }, activePreview.pattern);
    } catch {
      return null;
    }
  }, [activePreview, spec, stlOptions]);

  let stlUnavailableReason: string | null = null;
  if (charuco && !geometry) {
    if (!isCharucoStlAligned(spec)) {
      stlUnavailableReason = `STL output for ChArUco needs markers at ${Math.round(CHARUCO_STL_MARKER_RATIO * 100)}% of the square size (${(spec.squareSizeMm * CHARUCO_STL_MARKER_RATIO).toFixed(2)} mm for ${spec.squareSizeMm} mm squares). PDF output works at any valid marker size.`;
    } else if (previewError) {
      stlUnavailableReason = previewError;
    } else if (engine.state.status === 'error') {
      stlUnavailableReason = 'The OpenCV engine failed to load, so the ChArUco board cannot be rendered.';
    } else {
      stlUnavailableReason = 'Rendering the ChArUco pattern…';
    }
  }

  const bed = PRINTER_BEDS.find((item) => item.id === bedId) ?? PRINTER_BEDS[0]!;
  const pdfFit = useMemo(() => describePdfFit(spec, pdfOptions), [spec, pdfOptions]);
  const bedFit = geometry ? checkBedFit(geometry.totalWidthMm, geometry.totalHeightMm, bed) : null;
  const imagesExist = workspace.images.length > 0;
  const presets = charuco ? CHARUCO_PRESETS : CHECKERBOARD_PRESETS;
  const activePresetId = presets.find((preset) => targetLabel(preset.spec) === targetLabel(spec))?.id ?? null;

  const commitChange = (change: PendingChange) => {
    dispatch({ type: 'setTarget', spec: change.spec, name: change.name });
    if (change.pdf) setPdfOptions(change.pdf);
    if (change.stl) setStlOptions({ ...change.stl, invertParity: change.spec.kind === 'charuco' ? false : change.stl.invertParity });
    if (change.bedId) setBedId(change.bedId);
    setDownloadNote(null);
    setDownloadError(null);
  };

  const requestChange = (next: TargetSpec, extras: Omit<PendingChange, 'spec'> = {}) => {
    if (targetDetectionKey(next) === targetDetectionKey(spec) && next.squareSizeMm === spec.squareSizeMm && next.kind === spec.kind) {
      // Nothing about the geometry changed (only possible non-geometry fields are handled separately).
      return;
    }
    if (imagesExist && !targetsShareDetections(spec, next)) {
      setPendingChange({ ...extras, spec: next });
      return;
    }
    commitChange({ ...extras, spec: next });
  };

  const applyPreset = (preset: Preset) => {
    requestChange(preset.spec, { pdf: preset.pdf, stl: preset.stl, bedId: preset.bedId });
  };

  const switchKind = (kind: TargetSpec['kind']) => {
    if (spec.kind === kind) return;
    const preset = (kind === 'charuco' ? CHARUCO_PRESETS : CHECKERBOARD_PRESETS)[0]!;
    const name =
      workspace.targetName === 'My checkerboard' || workspace.targetName === 'My ChArUco board'
        ? kind === 'charuco'
          ? 'My ChArUco board'
          : 'My checkerboard'
        : workspace.targetName;
    requestChange(preset.spec, { pdf: preset.pdf, stl: preset.stl, bedId: preset.bedId, name });
  };

  const patchCheckerboard = (patch: Partial<Pick<CheckerboardSpec, 'innerCols' | 'innerRows'>>) => {
    if (!isCheckerboard(spec)) return;
    requestChange({ ...spec, ...patch });
  };

  const patchCharuco = (patch: Partial<Pick<CharucoSpec, 'squaresX' | 'squaresY' | 'squareSizeMm' | 'markerSizeMm'>>) => {
    if (!isCharuco(spec)) return;
    requestChange({ ...spec, ...patch });
  };

  const downloadPdf = async () => {
    setDownloadError(null);
    setDownloadNote(null);
    setBusy('pdf');
    try {
      let patternPng: Uint8Array | undefined;
      if (isCharuco(spec)) {
        if (engine.state.status !== 'ready') throw new Error('The OpenCV engine is still starting. Try again in a moment.');
        const rendered = await engine.client.renderCharucoSheet({ target: spec, pixelsPerSquare: 512 });
        patternPng = new Uint8Array(await rendered.blob.arrayBuffer());
      }
      const bytes = await generateSheetPdf(spec, pdfOptions, patternPng);
      saveFile(bytes, pdfFileName(spec, pdfOptions), 'application/pdf', () =>
        setDownloadNote('PDF sheet generated. Print it at 100% / Actual size and measure the 100 mm ruler.'),
      );
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'The PDF could not be generated.');
    } finally {
      setBusy(null);
    }
  };

  const downloadStl = (part: StlPart) => {
    setDownloadError(null);
    setDownloadNote(null);
    if (!geometry) {
      setDownloadError(stlUnavailableReason ?? 'STL output is not available for this target.');
      return;
    }
    setBusy(part);
    try {
      const bytes = generateSheetStl(geometry, part);
      const labels: Record<StlPart, string> = charuco
        ? {
            combined: 'Combined STL generated: substrate and raised ChArUco pattern in one file.',
            base: 'Substrate STL generated (light base / quiet border).',
            pads: 'Raised-pattern STL generated (black squares and AprilTag markers).',
          }
        : {
            combined: 'Combined STL generated: substrate and raised squares in one file.',
            base: 'Substrate STL generated (light squares / quiet border).',
            pads: 'Raised-squares STL generated (contrasting pads).',
          };
      saveFile(bytes, stlFileName(spec, part), 'model/stl', () => setDownloadNote(labels[part]));
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'The STL could not be generated.');
    } finally {
      setBusy(null);
    }
  };

  const downloadPrusa3mf = () => {
    setDownloadError(null);
    setDownloadNote(null);
    if (!geometry) {
      setDownloadError(stlUnavailableReason ?? '3D output is not available for this target.');
      return;
    }
    setBusy('3mf');
    try {
      const bytes = generatePrusaSlicer3mf(geometry);
      saveFile(bytes, prusaSlicer3mfFileName(spec), 'model/3mf', () =>
        setDownloadNote('PrusaSlicer 3MF generated: base = extruder 1, raised pattern = extruder 2.'),
      );
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'The PrusaSlicer 3MF could not be generated.');
    } finally {
      setBusy(null);
    }
  };

  const cols = squareColumns(spec);
  const rows = squareRows(spec);
  const totalCorners = innerCornerCount(spec);
  const patternWidth = boardWidthMm(spec);
  const patternHeight = boardHeightMm(spec);
  const displayWidth = geometry?.totalWidthMm ?? patternWidth + Math.max(0, stlOptions.borderMm) * 2;
  const displayHeight = geometry?.totalHeightMm ?? patternHeight + Math.max(0, stlOptions.borderMm) * 2;
  const displayDepth = stlOptions.baseThicknessMm + stlOptions.padReliefMm;

  return (
    <div className="mx-auto max-w-[70rem] space-y-5">
      <SectionHeading
        eyebrow="Step 1 · Calibration target"
        title="Pick a target. Print it flat, or print it in 3D."
        actions={
          <Button
            variant="primary"
            iconAfter={<ArrowRight className="size-4" aria-hidden />}
            onClick={() => dispatch({ type: 'setStep', step: 'capture' })}
            disabled={specErrors.length > 0}
          >
            Continue to capture
          </Button>
        }
      >
        Choose the board geometry once; the PDF sheet and 3D-printed plate use the same measurements.
      </SectionHeading>

      <Panel className="space-y-5">
        <div>
          <p className="eyebrow">Board geometry</p>
          <h3 className="mt-1 text-lg font-semibold tracking-[-0.02em]">Which board will you print?</h3>
        </div>

        <div role="radiogroup" aria-label="Calibration target type" className="grid gap-3 md:grid-cols-2">
          <button
            type="button"
            role="radio"
            aria-checked={!charuco}
            onClick={() => switchKind('checkerboard')}
            className={`rounded-[4px] border p-4 text-left transition-colors ${
              !charuco
                ? 'border-signal-400/50 bg-signal-950/40'
                : 'border-signal-300/15 bg-ink-950/35 hover:border-signal-300/35'
            }`}
          >
            <span className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-mist-100">Checkerboard</span>
              <span className={`grid size-5 place-items-center rounded-full border ${!charuco ? 'border-signal-400 bg-signal-400 text-[#021a30]' : 'border-signal-300/30 text-transparent'}`}>
                <Check className="size-3" aria-hidden />
              </span>
            </span>
            <span className="mt-1 block font-mono text-[0.62rem] uppercase tracking-[0.12em] text-signal-300/80">Classic · simplest</span>
            <span className="mt-2 block text-xs leading-5 text-mist-400">
              Classic squares. The whole board must be visible in every photo.
            </span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={charuco}
            onClick={() => switchKind('charuco')}
            className={`rounded-[4px] border p-4 text-left transition-colors ${
              charuco
                ? 'border-signal-400/50 bg-signal-950/40'
                : 'border-signal-300/15 bg-ink-950/35 hover:border-signal-300/35'
            }`}
          >
            <span className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-mist-100">ChArUco · AprilTag 36h11</span>
              <span className={`grid size-5 place-items-center rounded-full border ${charuco ? 'border-signal-400 bg-signal-400 text-[#021a30]' : 'border-signal-300/30 text-transparent'}`}>
                <Check className="size-3" aria-hidden />
              </span>
            </span>
            <span className="mt-1 block font-mono text-[0.62rem] uppercase tracking-[0.12em] text-signal-300/80">Robust · partial views</span>
            <span className="mt-2 block text-xs leading-5 text-mist-400">
              AprilTag markers tolerate partial views, glare and rotation.
            </span>
          </button>
        </div>

        <div className="space-y-2.5">
          <p className="eyebrow">Presets</p>
          <div className="grid gap-2.5 md:grid-cols-3">
            {presets.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`rounded-[4px] border px-3.5 py-3 text-left transition-colors ${
                    active
                      ? 'border-signal-400/45 bg-signal-950/45'
                      : 'border-signal-300/15 bg-ink-950/35 hover:border-signal-300/30 hover:bg-white/[0.035]'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2 text-sm font-semibold text-mist-100">
                    {preset.name}
                    {active && <Check className="size-3.5 text-signal-300" aria-hidden />}
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-mist-400">{preset.tagline}</span>
                </button>
              );
            })}
          </div>
        </div>

        <details className="rounded-[4px] border border-signal-300/15 bg-ink-950/30 px-4 py-3">
          <summary className="cursor-pointer font-mono text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-signal-300">
            Advanced options
          </summary>
          <div className="mt-4 space-y-4">
            <div className={charuco ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-4' : 'grid gap-4 sm:grid-cols-3'}>
              {isCheckerboard(spec) ? (
                <>
                  <NumberField
                    label="Inner corner columns"
                    value={spec.innerCols}
                    min={3}
                    max={20}
                    onChange={(innerCols) => patchCheckerboard({ innerCols })}
                  />
                  <NumberField
                    label="Inner corner rows"
                    value={spec.innerRows}
                    min={3}
                    max={15}
                    onChange={(innerRows) => patchCheckerboard({ innerRows })}
                  />
                  <NumberField
                    label="Square size"
                    value={spec.squareSizeMm}
                    min={5}
                    max={150}
                    step={0.5}
                    suffix="mm"
                    onChange={(squareSizeMm) => requestChange({ ...spec, squareSizeMm })}
                  />
                </>
              ) : (
                <>
                  <NumberField
                    label="Square columns"
                    value={spec.squaresX}
                    min={3}
                    max={20}
                    onChange={(squaresX) => patchCharuco({ squaresX })}
                  />
                  <NumberField
                    label="Square rows"
                    value={spec.squaresY}
                    min={3}
                    max={15}
                    onChange={(squaresY) => patchCharuco({ squaresY })}
                  />
                  <NumberField
                    label="Square size"
                    value={spec.squareSizeMm}
                    min={5}
                    max={150}
                    step={0.5}
                    suffix="mm"
                    onChange={(squareSizeMm) => patchCharuco(addMillimetres(spec, squareSizeMm) as CharucoSpec)}
                  />
                  <NumberField
                    label="Marker size"
                    value={spec.markerSizeMm}
                    min={Math.max(1, Number((spec.squareSizeMm * 0.2).toFixed(2)))}
                    max={Number((spec.squareSizeMm * 0.95).toFixed(2))}
                    step={0.25}
                    suffix="mm"
                    onChange={(markerSizeMm) => patchCharuco({ markerSizeMm })}
                    hint={`75% of square = ${(spec.squareSizeMm * CHARUCO_STL_MARKER_RATIO).toFixed(2)} mm.`}
                  />
                </>
              )}
            </div>

            <div className="flex items-start gap-2 rounded-[4px] border border-signal-300/15 bg-ink-950/35 px-4 py-3 text-xs leading-5 text-mist-400">
              <Info className="mt-0.5 size-3.5 shrink-0 text-signal-400" aria-hidden />
              <p>
                <strong className="text-mist-200">Why change these?</strong> More columns or rows add corners per view and
                strengthen the solve, but make the board larger — keep it inside the paper or printer bed. Larger squares
                are easier to detect from farther away; measure the printed squares and enter the true size so poses stay
                metric.
              </p>
            </div>
          </div>
        </details>

        {charuco && !isCharucoStlAligned(spec) && (
          <Alert
            tone="warning"
            icon={<Info className="size-4" />}
            title="STL output needs 75% markers"
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  patchCharuco({
                    markerSizeMm: Number((spec.squareSizeMm * CHARUCO_STL_MARKER_RATIO).toFixed(3)),
                  })
                }
              >
                Use {(spec.squareSizeMm * CHARUCO_STL_MARKER_RATIO).toFixed(2)} mm
              </Button>
            }
          >
            PDF sheets work at any valid marker size. For 3D printing, keep markers at 75% of the square so each
            AprilTag module lands on the printable grid.
          </Alert>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-signal-300/10 pt-4 text-xs text-mist-500">
          <span className="inline-flex items-center gap-1.5">
            <Ruler className="size-3.5 text-signal-400" aria-hidden />
            <strong className="font-semibold text-mist-300">{patternWidth} × {patternHeight} mm</strong>
          </span>
          <span>{cols} × {rows} squares</span>
          <span>{charuco ? `Markers: ${spec.markerSizeMm} mm inside ${spec.squareSizeMm} mm squares` : `${totalCorners} inner corners per view`}</span>
        </div>

        {specErrors.length > 0 && (
          <Alert tone="warning" icon={<Info className="size-4" />} title="Check the target geometry">
            <ul className="list-disc space-y-0.5 pl-4">
              {specErrors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </Alert>
        )}
      </Panel>

      <Panel
        padded={false}
        className={`flex flex-col overflow-hidden border-t-2 ${
          printMode === 'paper'
            ? 'border-t-[#f7f7f4]/80 shadow-[0_0_70px_-50px_rgba(247,247,244,0.7)]'
            : 'border-t-signal-400/80 shadow-[0_0_70px_-45px_rgba(0,199,253,0.9)]'
        }`}
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5 ${
            printMode === 'paper' ? 'bg-[#f7f7f4]/[0.045]' : 'bg-signal-950/25'
          }`}
        >
          <div className="flex items-center gap-3">
            <span
              className={`grid size-10 shrink-0 place-items-center rounded-[4px] border ${
                printMode === 'paper'
                  ? 'border-[#f7f7f4]/40 bg-[#f7f7f4] text-[#0a0a0c]'
                  : 'border-signal-400/50 bg-signal-950/75 text-signal-300'
              }`}
            >
              {printMode === 'paper' ? <FileText className="size-5" aria-hidden /> : <Box className="size-5" aria-hidden />}
            </span>
            <div>
              <p
                className={`font-mono text-[0.62rem] font-medium uppercase tracking-[0.16em] ${
                  printMode === 'paper' ? 'text-mist-300' : 'text-signal-300'
                }`}
              >
                {printMode === 'paper' ? '2D · Paper sheet' : '3D · Printed plate'}
              </p>
              <h3 className="mt-1 text-lg font-semibold tracking-[-0.02em] text-mist-100">
                {printMode === 'paper' ? 'Print a PDF sheet' : 'Print an STL plate'}
              </h3>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {printMode === 'paper' ? (
              <Badge tone={pdfFit.fits ? 'signal' : 'amber'}>{pdfFit.fits ? 'Fits page' : 'Does not fit'}</Badge>
            ) : (
              <Badge tone={geometry && bedFit?.fits ? 'signal' : 'amber'}>
                {!geometry ? (charuco ? 'Unavailable' : 'Too large') : bedFit?.fits ? 'Fits bed' : 'Too large'}
              </Badge>
            )}
            <div
              role="radiogroup"
              aria-label="Print format"
              className="inline-flex rounded-[4px] border border-signal-300/20 bg-ink-950/45 p-1"
            >
              <button
                type="button"
                role="radio"
                aria-checked={printMode === 'paper'}
                onClick={() => setPrintMode('paper')}
                className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 font-mono text-[0.62rem] font-semibold uppercase tracking-[0.1em] transition-colors ${
                  printMode === 'paper' ? 'bg-[#f7f7f4] text-[#0a0a0c]' : 'text-mist-400 hover:text-mist-100'
                }`}
              >
                <FileText className="size-3.5" aria-hidden /> 2D · Paper
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={printMode === 'plate'}
                onClick={() => setPrintMode('plate')}
                className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 font-mono text-[0.62rem] font-semibold uppercase tracking-[0.1em] transition-colors ${
                  printMode === 'plate' ? 'bg-signal-400 text-[#021a30]' : 'text-mist-400 hover:text-mist-100'
                }`}
              >
                <Box className="size-3.5" aria-hidden /> 3D · Printer
              </button>
            </div>
          </div>
        </div>

        {printMode === 'paper' ? (
          <div className="grid gap-0 border-t border-[#f7f7f4]/10 lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,0.9fr)]">
            <div className="flex items-center bg-[#f7f7f4]/[0.025] px-5 py-5 sm:px-6">
              <PdfPagePreview spec={spec} options={pdfOptions} charucoImageUrl={activePreview?.url} />
            </div>
            <div className="flex flex-col gap-4 border-t border-[#f7f7f4]/10 px-5 py-5 sm:px-6 lg:border-l lg:border-t-0">
              <p className="text-sm leading-6 text-mist-400">
                Print at <strong className="text-mist-200">100% / Actual size</strong>, turn off “Fit to page”, and check
                the 100 mm ruler before calibrating.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <SelectField
                  label="Paper"
                  value={pdfOptions.paper}
                  onValueChange={(value) => setPdfOptions((current) => ({ ...current, paper: value as PaperId }))}
                >
                  <option value="a4">A4 · 210 × 297 mm</option>
                  <option value="letter">US Letter · 8.5 × 11 in</option>
                </SelectField>
                <SelectField
                  label="Orientation"
                  value={pdfOptions.orientation}
                  onValueChange={(value) =>
                    setPdfOptions((current) => ({ ...current, orientation: value as PaperOrientation }))
                  }
                >
                  <option value="landscape">Landscape</option>
                  <option value="portrait">Portrait</option>
                </SelectField>
              </div>
              <NumberField
                label="Quiet border"
                value={pdfOptions.quietBorderMm}
                min={5}
                max={40}
                step={1}
                suffix="mm"
                onChange={(quietBorderMm) => setPdfOptions((current) => ({ ...current, quietBorderMm }))}
              />
              {!pdfFit.fits && <Alert tone="warning">{pdfFit.message}</Alert>}
              <div className="mt-auto">
                <Button
                  variant="primary"
                  icon={<Printer className="size-4" aria-hidden />}
                  onClick={() => void downloadPdf()}
                  loading={busy === 'pdf'}
                  disabled={!pdfFit.fits || specErrors.length > 0 || (charuco && engine.state.status !== 'ready')}
                  className="w-full"
                >
                  Download PDF sheet
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-0 border-t border-signal-300/15 lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,0.9fr)]">
            <div className="bg-[#02182f]/40 px-5 py-5 sm:px-6">
              {geometry ? (
                <StlPlatePreview spec={spec} options={effectiveStlOptions} geometry={geometry} />
              ) : (
                <div className="flex min-h-64 items-center justify-center rounded-lg border border-signal-300/15 blueprint-well p-6 text-center text-xs leading-5 text-mist-400">
                  {stlUnavailableReason ?? 'Rendering the ChArUco pattern…'}
                </div>
              )}
              <div className="mt-3 flex items-center justify-between gap-3 text-xs text-mist-500">
                <span>
                  {charuco
                    ? geometry
                      ? `${geometry.raisedRects.length} raised regions · AprilTag 36h11`
                      : 'ChArUco pattern'
                    : `${geometry?.raisedSquares.length ?? 0} raised pads`}
                </span>
                <span className="num text-right">
                  {displayWidth} × {displayHeight} × {displayDepth} mm
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-4 border-t border-signal-300/15 px-5 py-5 sm:px-6 lg:border-l lg:border-t-0">
              <p className="text-sm leading-6 text-mist-400">
                {charuco
                  ? 'A flat light plate with the ChArUco pattern raised in a contrasting filament — the same geometry as the PDF.'
                  : 'A flat light plate with the dark squares raised in a contrasting filament — the same geometry as the PDF.'}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="Printer bed" value={bedId} onValueChange={setBedId} className="col-span-2">
                  {PRINTER_BEDS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </SelectField>
                <NumberField
                  label="Quiet border"
                  value={stlOptions.borderMm}
                  min={5}
                  max={40}
                  step={1}
                  suffix="mm"
                  onChange={(borderMm) => setStlOptions((current) => ({ ...current, borderMm }))}
                />
                <NumberField
                  label="Base thickness"
                  value={stlOptions.baseThicknessMm}
                  min={2}
                  max={10}
                  step={0.5}
                  suffix="mm"
                  onChange={(baseThicknessMm) => setStlOptions((current) => ({ ...current, baseThicknessMm }))}
                />
                <NumberField
                  label="Raised pads"
                  value={stlOptions.padReliefMm}
                  min={0.2}
                  max={1.2}
                  step={0.1}
                  suffix="mm"
                  onChange={(padReliefMm) => setStlOptions((current) => ({ ...current, padReliefMm }))}
                />
                {!charuco && (
                  <div className="flex items-end pb-1">
                    <Checkbox
                      label="Invert raised squares"
                      checked={stlOptions.invertParity}
                      onChange={(invertParity) => setStlOptions((current) => ({ ...current, invertParity }))}
                    />
                  </div>
                )}
              </div>
              {stlUnavailableReason ? (
                <Alert tone="warning">{stlUnavailableReason}</Alert>
              ) : (
                bedFit && (!bedFit.fits || bedFit.rotated) && <Alert tone={bedFit.fits ? 'info' : 'warning'}>{bedFit.message}</Alert>
              )}
              <div className="mt-auto flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  icon={<Download className="size-4" aria-hidden />}
                  onClick={() => downloadStl('combined')}
                  loading={busy === 'combined'}
                  disabled={!geometry || !bedFit?.fits || specErrors.length > 0}
                  className="flex-1"
                >
                  Download STL
                </Button>
                <Button
                  variant="secondary"
                  onClick={downloadPrusa3mf}
                  loading={busy === '3mf'}
                  disabled={!geometry || !bedFit?.fits || specErrors.length > 0}
                  title="PrusaSlicer project: base on extruder 1, raised pattern on extruder 2"
                >
                  PrusaSlicer 3MF
                </Button>
                <Button variant="secondary" onClick={() => downloadStl('base')} loading={busy === 'base'} disabled={!geometry || specErrors.length > 0}>
                  Base
                </Button>
                <Button variant="secondary" onClick={() => downloadStl('pads')} loading={busy === 'pads'} disabled={!geometry || specErrors.length > 0}>
                  Pads
                </Button>
              </div>
              <p className="text-xs leading-5 text-mist-500">
                PrusaSlicer 3MF is a 2-color project: base on extruder 1, raised pattern on extruder 2.
              </p>
            </div>
          </div>
        )}
      </Panel>

      {(downloadNote || downloadError) && (
        <Alert tone={downloadError ? 'danger' : 'success'} icon={downloadError ? <Info className="size-4" /> : <Check className="size-4" />}>
          {downloadError ?? downloadNote}
        </Alert>
      )}

      {printMode === 'plate' && (
        <details className="rounded-[4px] border border-signal-300/15 bg-ink-950/30 px-4 py-3 text-xs text-mist-400">
          <summary className="cursor-pointer font-mono text-[0.6rem] font-semibold uppercase tracking-[0.14em] text-signal-300">
            3D printing notes
          </summary>
          <ul className="mt-2 grid gap-1.5 leading-5 sm:grid-cols-2">
            <li>
              <strong className="text-mist-200">Single extruder:</strong> print the combined STL and swap filament at the
              base height.
            </li>
            <li>
              <strong className="text-mist-200">Multi-material:</strong> print Base and Pads separately and keep the same
              orientation.
            </li>
            <li>
              <strong className="text-mist-200">Surface:</strong> matte filament, no ironing, flat with solid infill.
            </li>
            {charuco ? (
              <li>
                <strong className="text-mist-200">Markers:</strong> keep markers at 75% of the square so AprilTag modules
                print cleanly.
              </li>
            ) : (
              <li>
                <strong className="text-mist-200">Scale:</strong> measure ten squares, divide by ten, and enter the true
                square size.
              </li>
            )}
          </ul>
        </details>
      )}

      <ConfirmDialog
        open={pendingChange !== null}
        title="Change the calibration target?"
        description={`This replaces the current target and removes the ${workspace.images.length} captured image${workspace.images.length === 1 ? '' : 's'} and the current solve, because their detected points no longer match the new target. Saved calibrations stay in your library.`}
        confirmLabel="Change target & clear captures"
        onClose={() => setPendingChange(null)}
        onConfirm={() => {
          if (pendingChange) commitChange(pendingChange);
          setPendingChange(null);
        }}
      />
    </div>
  );
}
