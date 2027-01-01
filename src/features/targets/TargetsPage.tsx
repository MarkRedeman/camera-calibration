import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  Check,
  Download,
  FileText,
  Info,
  Printer,
  Ruler,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Alert, Badge, Button, Panel, SectionHeading } from '@/components/ui/primitives';
import { Checkbox, NumberField, SelectField, TextField } from '@/components/ui/forms';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useWorkspace } from '@/app/WorkspaceContext';
import {
  boardHeightMm,
  boardWidthMm,
  innerCornerCount,
  squareColumns,
  squareRows,
  targetLabel,
  validateTargetSpec,
} from '@/domain/target';
import type { CheckerboardSpec } from '@/domain/target';
import {
  DEFAULT_STL_OPTIONS,
  PRINTER_BEDS,
  buildSheetGeometry,
  checkBedFit,
  type StlSheetOptions,
} from '@/lib/sheets/geometry';
import {
  DEFAULT_PDF_OPTIONS,
  PAPER_SIZES_MM,
  describePdfFit,
  generateSheetPdf,
  pdfFileName,
  type PaperId,
  type PaperOrientation,
  type PdfSheetOptions,
} from '@/lib/sheets/pdf';
import { generateSheetStl, stlFileName, type StlPart } from '@/lib/sheets/stl';
import { downloadBytes } from '@/lib/download';
import { PdfPagePreview, StlPlatePreview } from './SheetPreview';

function saveFile(bytes: Uint8Array, filename: string, mime: string, action: () => void) {
  downloadBytes(bytes, filename, mime);
  action();
}

interface Preset {
  id: string;
  name: string;
  tagline: string;
  spec: CheckerboardSpec;
  pdf: PdfSheetOptions;
  stl: StlSheetOptions;
  bedId: string;
}

const PRESETS: Preset[] = [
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

export function TargetsPage() {
  const { workspace, dispatch } = useWorkspace();
  const spec = workspace.targetSpec;
  const specErrors = useMemo(() => validateTargetSpec(spec), [spec]);

  const [pdfOptions, setPdfOptions] = useState<PdfSheetOptions>(DEFAULT_PDF_OPTIONS);
  const [stlOptions, setStlOptions] = useState<StlSheetOptions>(DEFAULT_STL_OPTIONS);
  const [bedId, setBedId] = useState(PRINTER_BEDS.find((bed) => bed.id === 'bambu-x1-p1')?.id ?? PRINTER_BEDS[0]!.id);
  const [pendingGeometry, setPendingGeometry] = useState<{ innerCols: number; innerRows: number } | null>(null);
  const [pendingPreset, setPendingPreset] = useState<Preset | null>(null);
  const [busy, setBusy] = useState<'pdf' | StlPart | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const bed = PRINTER_BEDS.find((item) => item.id === bedId) ?? PRINTER_BEDS[0]!;
  const pdfFit = useMemo(() => describePdfFit(spec, pdfOptions), [spec, pdfOptions]);
  const geometry = useMemo(() => buildSheetGeometry(spec, stlOptions), [spec, stlOptions]);
  const bedFit = useMemo(
    () => checkBedFit(geometry.totalWidthMm, geometry.totalHeightMm, bed),
    [geometry.totalWidthMm, geometry.totalHeightMm, bed],
  );

  const imagesExist = workspace.images.length > 0;

  const applySpec = (next: CheckerboardSpec, nextPdf?: PdfSheetOptions, nextStl?: StlSheetOptions, nextBedId?: string) => {
    dispatch({ type: 'setTargetMeta', squareSizeMm: next.squareSizeMm });
    if (next.innerCols !== spec.innerCols || next.innerRows !== spec.innerRows) {
      dispatch({ type: 'setTargetGeometry', innerCols: next.innerCols, innerRows: next.innerRows });
    }
    if (nextPdf) setPdfOptions(nextPdf);
    if (nextStl) setStlOptions(nextStl);
    if (nextBedId) setBedId(nextBedId);
    setDownloadNote(null);
    setDownloadError(null);
  };

  const requestGeometry = (next: { innerCols?: number; innerRows?: number }) => {
    const innerCols = next.innerCols ?? spec.innerCols;
    const innerRows = next.innerRows ?? spec.innerRows;
    if (innerCols === spec.innerCols && innerRows === spec.innerRows) return;
    if (imagesExist) {
      setPendingGeometry({ innerCols, innerRows });
    } else {
      dispatch({ type: 'setTargetGeometry', innerCols, innerRows });
    }
  };

  const applyPreset = (preset: Preset) => {
    if (imagesExist) {
      setPendingPreset(preset);
      setPendingGeometry({ innerCols: preset.spec.innerCols, innerRows: preset.spec.innerRows });
      return;
    }
    applySpec(preset.spec, preset.pdf, preset.stl, preset.bedId);
  };

  const downloadPdf = async () => {
    setDownloadError(null);
    setDownloadNote(null);
    setBusy('pdf');
    try {
      const bytes = await generateSheetPdf(spec, pdfOptions);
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
    setBusy(part);
    try {
      const bytes = generateSheetStl(geometry, part);
      const labels: Record<StlPart, string> = {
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

  const cols = squareColumns(spec);
  const rows = squareRows(spec);
  const totalCorners = innerCornerCount(spec);

  return (
    <div className="space-y-6">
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
        Everything is measured from a checkerboard with known square size. Use the same target when you capture and
        calibrate — a PDF sheet and a 3D-printed plate of the same geometry are interchangeable.
      </SectionHeading>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(22rem,26rem)]">
        <div className="space-y-5">
          <Panel className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow">Target geometry</p>
                <h3 className="mt-1 text-lg font-semibold tracking-[-0.02em]">What is printed on your sheet?</h3>
              </div>
              <Badge tone="signal">
                <ShieldCheck className="size-3" aria-hidden /> {totalCorners} corners per view
              </Badge>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <TextField
                label="Target name"
                value={workspace.targetName}
                onValueChange={(name) => dispatch({ type: 'setTargetMeta', name })}
                placeholder="Office checkerboard"
                optional
              />
              <NumberField
                label="Inner corner columns"
                value={spec.innerCols}
                min={3}
                max={20}
                onChange={(innerCols) => requestGeometry({ innerCols })}
                hint="Corners, not squares."
              />
              <NumberField
                label="Inner corner rows"
                value={spec.innerRows}
                min={3}
                max={15}
                onChange={(innerRows) => requestGeometry({ innerRows })}
                hint="Must differ from columns."
              />
              <NumberField
                label="Square size"
                value={spec.squareSizeMm}
                min={5}
                max={150}
                step={0.5}
                suffix="mm"
                onChange={(squareSizeMm) => dispatch({ type: 'setTargetMeta', squareSizeMm })}
                hint="Measure ten squares, divide by ten."
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-signal-300/15 bg-ink-950/35 px-4 py-3 text-xs text-mist-400">
              <span className="inline-flex items-center gap-1.5">
                <Ruler className="size-3.5 text-signal-400" aria-hidden />
                Pattern <strong className="font-semibold text-mist-200">{boardWidthMm(spec)} × {boardHeightMm(spec)} mm</strong>
              </span>
              <span>
                {cols} × {rows} squares ({totalCorners} inner corners)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Info className="size-3.5" aria-hidden />
                OpenCV counts inner corners: {spec.innerCols} × {spec.innerRows}, not {cols} × {rows}.
              </span>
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

            <div className="space-y-2.5">
              <p className="eyebrow">Quick presets</p>
              <div className="grid gap-2.5 md:grid-cols-3">
                {PRESETS.map((preset) => {
                  const active = targetLabel(spec) === targetLabel(preset.spec);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className={`rounded-lg border px-3.5 py-3 text-left transition-colors ${
                        active
                          ? 'border-signal-400/45 bg-signal-950/45'
                          : 'border-signal-300/15 bg-ink-950/30 hover:border-signal-300/35 hover:bg-white/[0.035]'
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
          </Panel>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">2D · Paper</p>
                  <h3 className="mt-1 flex items-center gap-2 text-lg font-semibold tracking-[-0.02em]">
                    <FileText className="size-4 text-signal-300" aria-hidden /> Print a PDF sheet
                  </h3>
                </div>
                <Badge tone={pdfFit.fits ? 'signal' : 'amber'}>{pdfFit.fits ? 'Fits page' : 'Does not fit'}</Badge>
              </div>
              <p className="text-sm leading-6 text-mist-400">
                A vector PDF with a 100 mm ruler. Print at <strong className="text-mist-200">100% / Actual size</strong> and
                turn off “Fit to page”. Check the ruler with a real ruler before calibrating.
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
                hint="White space around the pattern. It helps OpenCV find the outer squares."
              />
              <Alert tone={pdfFit.fits ? 'info' : 'warning'}>{pdfFit.message}</Alert>
              <div className="mt-auto">
                <Button
                  variant="primary"
                  icon={<Printer className="size-4" aria-hidden />}
                  onClick={() => void downloadPdf()}
                  loading={busy === 'pdf'}
                  disabled={!pdfFit.fits || specErrors.length > 0}
                  className="w-full"
                >
                  Download PDF sheet
                </Button>
              </div>
            </Panel>

            <Panel className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">3D · Printer</p>
                  <h3 className="mt-1 flex items-center gap-2 text-lg font-semibold tracking-[-0.02em]">
                    <Box className="size-4 text-signal-300" aria-hidden /> Print an STL plate
                  </h3>
                </div>
                <Badge tone={bedFit.fits ? 'signal' : 'amber'}>{bedFit.fits ? 'Fits bed' : 'Too large'}</Badge>
              </div>
              <p className="text-sm leading-6 text-mist-400">
                A rigid {stlOptions.baseThicknessMm} mm substrate in your light filament, with the dark squares raised{' '}
                {stlOptions.padReliefMm} mm in a contrasting filament. The whole plate is{' '}
                <strong className="text-mist-200">{geometry.totalWidthMm} × {geometry.totalHeightMm} mm</strong>.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <SelectField
                  label="Printer bed"
                  value={bedId}
                  onValueChange={setBedId}
                  className="col-span-2"
                >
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
                  hint="Enough for colour contrast."
                />
                <div className="flex items-end pb-1">
                  <Checkbox
                    label="Invert raised squares"
                    checked={stlOptions.invertParity}
                    onChange={(invertParity) => setStlOptions((current) => ({ ...current, invertParity }))}
                    hint="For a dark base and light pads."
                  />
                </div>
              </div>
              <Alert tone={bedFit.fits ? 'info' : 'warning'}>{bedFit.message}</Alert>
              <div className="mt-auto flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  icon={<Download className="size-4" aria-hidden />}
                  onClick={() => downloadStl('combined')}
                  loading={busy === 'combined'}
                  disabled={!bedFit.fits || specErrors.length > 0}
                  className="flex-1"
                >
                  Download STL
                </Button>
                <Button variant="secondary" onClick={() => downloadStl('base')} loading={busy === 'base'} disabled={specErrors.length > 0}>
                  Base
                </Button>
                <Button variant="secondary" onClick={() => downloadStl('pads')} loading={busy === 'pads'} disabled={specErrors.length > 0}>
                  Pads
                </Button>
              </div>
            </Panel>
          </div>

          <Panel className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-signal-300" aria-hidden />
              <h3 className="text-sm font-semibold">Printing a 3D plate that detects cleanly</h3>
            </div>
            <div className="grid gap-x-6 gap-y-2 text-sm leading-6 text-mist-400 sm:grid-cols-2">
              <p>
                <strong className="text-mist-200">Single extruder:</strong> print the combined STL in your light colour, add a
                colour change (M600 / pause at height) when the light base is finished, then switch to the dark filament for the
                raised pads.
              </p>
              <p>
                <strong className="text-mist-200">Multi-material:</strong> use the separate base and pads STLs with one extruder
                per part. Keep both parts in the same orientation.
              </p>
              <p>
                <strong className="text-mist-200">Surface:</strong> use matte filaments; skip ironing over the pattern. Print
                flat with enough perimeters or solid infill so the plate stays flat.
              </p>
              <p>
                <strong className="text-mist-200">Measure once:</strong> calipers on ten squares divided by ten gives the true
                square size. Enter that measured value above for accurate metric extrinsics.
              </p>
            </div>
            <p className="flex items-start gap-2 border-t border-signal-300/15 pt-3 text-xs leading-5 text-mist-500">
              <Box className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              An STL has no units or colours. Import it as millimetres. The combined file contains the light substrate plus the
              raised pads as closed solids touching at the pad bases, which your slicer unions automatically.
            </p>
          </Panel>
        </div>

        <div className="space-y-5 xl:sticky xl:top-24 xl:self-start">
          <Panel className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow">Live preview</p>
                <h3 className="mt-1 text-base font-semibold tracking-[-0.02em]">2D sheet</h3>
              </div>
              <span className="num text-xs text-mist-400">
                {PAPER_SIZES_MM[pdfOptions.paper].label} · {pdfOptions.orientation}
              </span>
            </div>
            <PdfPagePreview spec={spec} options={pdfOptions} />
          </Panel>
          <Panel className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow">Live preview</p>
                <h3 className="mt-1 text-base font-semibold tracking-[-0.02em]">3D plate</h3>
              </div>
              <span className="num text-xs text-mist-400">
                {geometry.totalWidthMm} × {geometry.totalHeightMm} × {geometry.totalHeightWithPadsMm} mm
              </span>
            </div>
            <StlPlatePreview spec={spec} options={stlOptions} />
            <div className="flex items-center justify-between text-xs text-mist-500">
              <span>{geometry.raisedSquares.length} raised pads</span>
              <span>{stlFileName(spec, 'combined')}</span>
            </div>
          </Panel>
          {(downloadNote || downloadError) && (
            <Alert tone={downloadError ? 'danger' : 'success'} icon={downloadError ? <Info className="size-4" /> : <Check className="size-4" />}>
              {downloadError ?? downloadNote}
            </Alert>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={pendingGeometry !== null}
        title="Change the target geometry?"
        description={`Changing inner corners from ${spec.innerCols} × ${spec.innerRows} to ${pendingGeometry?.innerCols ?? spec.innerCols} × ${pendingGeometry?.innerRows ?? spec.innerRows} removes the ${workspace.images.length} captured image${workspace.images.length === 1 ? '' : 's'} and the current solve, because their corner grids no longer match this target. Saved calibrations stay in your library.`}
        confirmLabel="Change target & clear captures"
        onClose={() => {
          setPendingGeometry(null);
          setPendingPreset(null);
        }}
        onConfirm={() => {
          if (pendingPreset) {
            applySpec(pendingPreset.spec, pendingPreset.pdf, pendingPreset.stl, pendingPreset.bedId);
          } else if (pendingGeometry) {
            dispatch({ type: 'setTargetGeometry', innerCols: pendingGeometry.innerCols, innerRows: pendingGeometry.innerRows });
          }
          setPendingGeometry(null);
          setPendingPreset(null);
        }}
      />
    </div>
  );
}

