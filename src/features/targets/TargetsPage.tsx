import { useMemo } from 'react';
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
import { ChoiceCard } from '@/components/ui/choice-card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Disclosure } from '@/components/ui/disclosure';
import { useWorkspace } from '@/app/WorkspaceContext';
import { useVisionEngine } from '@/lib/opencv/useVisionEngine';
import {
  boardHeightMm,
  boardWidthMm,
  CHARUCO_STL_MARKER_RATIO,
  innerCornerCount,
  isCharuco,
  isCharucoStlAligned,
  isCheckerboard,
  squareColumns,
  squareRows,
  targetLabel,
  validateTargetSpec,
  type CharucoSpec,
  type CheckerboardSpec,
  type TargetSpec,
} from '@/features/targets/target';
import { PRINTER_BEDS, checkBedFit, type SheetGeometry, type StlSheetOptions } from '@/lib/sheets/geometry';
import { describePdfFit, type PdfSheetOptions } from '@/lib/sheets/pdf';
import type { StlPart } from '@/lib/sheets/stl';
import { PdfPagePreview, StlPlatePreview } from './SheetPreview';
import { CHARUCO_PRESETS, CHECKERBOARD_PRESETS, type Preset } from './targetPresets';
import {
  useCharucoSheetPreview,
  useTargetChangeRequest,
  useTargetDownloads,
  useTargetGeometry,
  useTargetSheetOptions,
  type PrintMode,
  type RenderedPreview,
} from './useTargetPlanner';

function addMillimetres(spec: TargetSpec, squareSizeMm: number): TargetSpec {
  if (isCheckerboard(spec)) return { ...spec, squareSizeMm };
  const ratio = spec.markerSizeMm / spec.squareSizeMm;
  return { ...spec, squareSizeMm, markerSizeMm: Number((squareSizeMm * ratio).toFixed(3)) };
}

function TargetTypePicker({
  charuco,
  onSwitch,
}: {
  charuco: boolean;
  onSwitch: (kind: TargetSpec['kind']) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Calibration target type" className="grid gap-3 md:grid-cols-2">
      <ChoiceCard
        role="radio"
        selected={!charuco}
        onClick={() => onSwitch('checkerboard')}
        title="Checkerboard"
        description="Classic squares, simplest to print. The whole board must be visible in every photo."
      />
      <ChoiceCard
        role="radio"
        selected={charuco}
        onClick={() => onSwitch('charuco')}
        title="ChArUco · AprilTag 36h11"
        description="AprilTag markers tolerate partial views, glare and rotation."
      />
    </div>
  );
}

function PresetPicker({
  presets,
  activePresetId,
  onApply,
}: {
  presets: readonly Preset[];
  activePresetId: string | null;
  onApply: (preset: Preset) => void;
}) {
  return (
    <div className="space-y-2.5">
      <p className="text-xs font-medium text-ink-mid">Presets</p>
      <div className="grid gap-2.5 md:grid-cols-3">
        {presets.map((preset) => (
          <ChoiceCard
            key={preset.id}
            size="sm"
            indicator="check"
            selected={activePresetId === preset.id}
            onClick={() => onApply(preset)}
            title={preset.name}
            description={preset.tagline}
          />
        ))}
      </div>
    </div>
  );
}

function AdvancedTargetOptions({
  spec,
  charuco,
  onPatchCheckerboard,
  onPatchCharuco,
  onRequestChange,
}: {
  spec: TargetSpec;
  charuco: boolean;
  onPatchCheckerboard: (patch: Partial<Pick<CheckerboardSpec, 'innerCols' | 'innerRows'>>) => void;
  onPatchCharuco: (
    patch: Partial<Pick<CharucoSpec, 'squaresX' | 'squaresY' | 'squareSizeMm' | 'markerSizeMm'>>,
  ) => void;
  onRequestChange: (next: TargetSpec) => void;
}) {
  return (
    <Disclosure summary="Advanced options">
      <div className="space-y-4">
        <div className={charuco ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-4' : 'grid gap-4 sm:grid-cols-3'}>
          {isCheckerboard(spec) ? (
            <>
              <NumberField
                label="Inner corner columns"
                value={spec.innerCols}
                min={3}
                max={20}
                onChange={(innerCols) => onPatchCheckerboard({ innerCols })}
              />
              <NumberField
                label="Inner corner rows"
                value={spec.innerRows}
                min={3}
                max={15}
                onChange={(innerRows) => onPatchCheckerboard({ innerRows })}
              />
              <NumberField
                label="Square size"
                value={spec.squareSizeMm}
                min={5}
                max={150}
                step={0.5}
                suffix="mm"
                onChange={(squareSizeMm) => onRequestChange({ ...spec, squareSizeMm })}
              />
            </>
          ) : (
            <>
              <NumberField
                label="Square columns"
                value={spec.squaresX}
                min={3}
                max={20}
                onChange={(squaresX) => onPatchCharuco({ squaresX })}
              />
              <NumberField
                label="Square rows"
                value={spec.squaresY}
                min={3}
                max={15}
                onChange={(squaresY) => onPatchCharuco({ squaresY })}
              />
              <NumberField
                label="Square size"
                value={spec.squareSizeMm}
                min={5}
                max={150}
                step={0.5}
                suffix="mm"
                onChange={(squareSizeMm) => onPatchCharuco(addMillimetres(spec, squareSizeMm) as CharucoSpec)}
              />
              <NumberField
                label="Marker size"
                value={spec.markerSizeMm}
                min={Math.max(1, Number((spec.squareSizeMm * 0.2).toFixed(2)))}
                max={Number((spec.squareSizeMm * 0.95).toFixed(2))}
                step={0.25}
                suffix="mm"
                onChange={(markerSizeMm) => onPatchCharuco({ markerSizeMm })}
                hint={`75% of square = ${(spec.squareSizeMm * CHARUCO_STL_MARKER_RATIO).toFixed(2)} mm.`}
              />
            </>
          )}
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-line/70 bg-paper/45 px-4 py-3 text-xs leading-5 text-ink-mute">
          <Info className="mt-0.5 size-3.5 shrink-0 text-accent-bright" aria-hidden />
          <p>
            <strong className="text-ink-soft">Why change these?</strong> More corners strengthen the solve but enlarge
            the board; keep it inside the paper or bed. Measure the printed squares and enter their true size so poses
            stay in millimetres.
          </p>
        </div>
      </div>
    </Disclosure>
  );
}

function StlMarkerAlert({ spec, onUseStandardMarkers }: { spec: CharucoSpec; onUseStandardMarkers: () => void }) {
  return (
    <Alert
      tone="warning"
      icon={<Info className="size-4" />}
      title="STL output needs 75% markers"
      action={
        <Button variant="secondary" size="sm" onClick={onUseStandardMarkers}>
          Use {(spec.squareSizeMm * CHARUCO_STL_MARKER_RATIO).toFixed(2)} mm
        </Button>
      }
    >
      PDF sheets work at any valid marker size. For 3D printing, keep markers at 75% of the square so each
      AprilTag module lands on the printable grid.
    </Alert>
  );
}

function TargetFacts({
  spec,
  cols,
  rows,
  totalCorners,
  patternWidth,
  patternHeight,
}: {
  spec: TargetSpec;
  cols: number;
  rows: number;
  totalCorners: number;
  patternWidth: number;
  patternHeight: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line/60 pt-4 text-xs text-ink-faint">
      <span className="inline-flex items-center gap-1.5">
        <Ruler className="size-3.5 text-accent-bright" aria-hidden />
        <strong className="font-semibold text-ink-mid">
          {patternWidth} × {patternHeight} mm
        </strong>
      </span>
      <span>
        {cols} × {rows} squares
      </span>
      <span>
        {isCharuco(spec)
          ? `Markers: ${spec.markerSizeMm} mm inside ${spec.squareSizeMm} mm squares`
          : `${totalCorners} inner corners per view`}
      </span>
    </div>
  );
}

function TargetSetupPanel({
  charuco,
  spec,
  specErrors,
  presets,
  activePresetId,
  onSwitchKind,
  onApplyPreset,
  onPatchCheckerboard,
  onPatchCharuco,
  onRequestChange,
  cols,
  rows,
  totalCorners,
  patternWidth,
  patternHeight,
}: {
  charuco: boolean;
  spec: TargetSpec;
  specErrors: string[];
  presets: readonly Preset[];
  activePresetId: string | null;
  onSwitchKind: (kind: TargetSpec['kind']) => void;
  onApplyPreset: (preset: Preset) => void;
  onPatchCheckerboard: (patch: Partial<Pick<CheckerboardSpec, 'innerCols' | 'innerRows'>>) => void;
  onPatchCharuco: (
    patch: Partial<Pick<CharucoSpec, 'squaresX' | 'squaresY' | 'squareSizeMm' | 'markerSizeMm'>>,
  ) => void;
  onRequestChange: (next: TargetSpec) => void;
  cols: number;
  rows: number;
  totalCorners: number;
  patternWidth: number;
  patternHeight: number;
}) {
  return (
    <Panel className="space-y-5">
      <TargetTypePicker charuco={charuco} onSwitch={onSwitchKind} />

      <PresetPicker presets={presets} activePresetId={activePresetId} onApply={onApplyPreset} />

      <AdvancedTargetOptions
        spec={spec}
        charuco={charuco}
        onPatchCheckerboard={onPatchCheckerboard}
        onPatchCharuco={onPatchCharuco}
        onRequestChange={onRequestChange}
      />

      {isCharuco(spec) && !isCharucoStlAligned(spec) && (
        <StlMarkerAlert
          spec={spec}
          onUseStandardMarkers={() =>
            onPatchCharuco({ markerSizeMm: Number((spec.squareSizeMm * CHARUCO_STL_MARKER_RATIO).toFixed(3)) })
          }
        />
      )}

      <TargetFacts
        spec={spec}
        cols={cols}
        rows={rows}
        totalCorners={totalCorners}
        patternWidth={patternWidth}
        patternHeight={patternHeight}
      />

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
  );
}

function PaperOutput({
  spec,
  pdfOptions,
  onPatchPdf,
  pdfFit,
  activePreview,
  busy,
  canDownload,
  onDownload,
}: {
  spec: TargetSpec;
  pdfOptions: PdfSheetOptions;
  onPatchPdf: (patch: Partial<PdfSheetOptions>) => void;
  pdfFit: ReturnType<typeof describePdfFit>;
  activePreview: RenderedPreview | null;
  busy: 'pdf' | StlPart | '3mf' | null;
  canDownload: boolean;
  onDownload: () => void;
}) {
  return (
    <div className="grid gap-0 border-t border-line/60 lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,0.9fr)]">
      <div className="flex items-center bg-paper/30 px-5 py-5 sm:px-6">
        <PdfPagePreview spec={spec} options={pdfOptions} charucoImageUrl={activePreview?.url} />
      </div>
      <div className="flex flex-col gap-4 border-t border-line/60 px-5 py-5 sm:px-6 lg:border-l lg:border-t-0">
        <p className="text-sm leading-6 text-ink-mute">
          Print at <strong className="text-ink-soft">100% / Actual size</strong> and check the 100 mm ruler before
          calibrating.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            label="Paper"
            value={pdfOptions.paper}
            onValueChange={(value) => onPatchPdf({ paper: value as PdfSheetOptions['paper'] })}
          >
            <option value="a4">A4 · 210 × 297 mm</option>
            <option value="letter">US Letter · 8.5 × 11 in</option>
          </SelectField>
          <SelectField
            label="Orientation"
            value={pdfOptions.orientation}
            onValueChange={(value) => onPatchPdf({ orientation: value as PdfSheetOptions['orientation'] })}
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
          onChange={(quietBorderMm) => onPatchPdf({ quietBorderMm })}
        />
        {!pdfFit.fits && <Alert tone="warning">{pdfFit.message}</Alert>}
        <div className="mt-auto">
          <Button
            variant="primary"
            icon={<Printer className="size-4" aria-hidden />}
            onClick={onDownload}
            loading={busy === 'pdf'}
            disabled={!canDownload}
            className="w-full"
          >
            Download PDF sheet
          </Button>
        </div>
      </div>
    </div>
  );
}

function PlateOutput({
  spec,
  charuco,
  stlOptions,
  onPatchStl,
  bedId,
  onBedChange,
  bedFit,
  geometry,
  effectiveStlOptions,
  stlUnavailableReason,
  busy,
  specHasErrors,
  onDownloadStl,
  onDownloadPrusa3mf,
  displayWidth,
  displayHeight,
  displayDepth,
}: {
  spec: TargetSpec;
  charuco: boolean;
  stlOptions: StlSheetOptions;
  onPatchStl: (patch: Partial<StlSheetOptions>) => void;
  bedId: string;
  onBedChange: (bedId: string) => void;
  bedFit: ReturnType<typeof checkBedFit> | null;
  geometry: SheetGeometry | null;
  effectiveStlOptions: StlSheetOptions;
  stlUnavailableReason: string | null;
  busy: 'pdf' | StlPart | '3mf' | null;
  specHasErrors: boolean;
  onDownloadStl: (part: StlPart) => void;
  onDownloadPrusa3mf: () => void;
  displayWidth: number;
  displayHeight: number;
  displayDepth: number;
}) {
  return (
    <div className="grid gap-0 border-t border-line/60 lg:grid-cols-[minmax(0,1.1fr)_minmax(18rem,0.9fr)]">
      <div className="bg-paper/30 px-5 py-5 sm:px-6">
        {geometry ? (
          <StlPlatePreview spec={spec} options={effectiveStlOptions} geometry={geometry} />
        ) : (
          <div className="flex min-h-64 items-center justify-center rounded-lg border border-line/60 preview-well p-6 text-center text-xs leading-5 text-ink-mute">
            {stlUnavailableReason ?? 'Rendering the ChArUco pattern…'}
          </div>
        )}
        <div className="mt-3 flex items-center justify-between gap-3 text-xs text-ink-faint">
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
      <div className="flex flex-col gap-4 border-t border-line/60 px-5 py-5 sm:px-6 lg:border-l lg:border-t-0">
        <p className="text-sm leading-6 text-ink-mute">
          {charuco
            ? 'A flat light plate with the ChArUco pattern raised in a contrasting filament — the same geometry as the PDF.'
            : 'A flat light plate with the dark squares raised in a contrasting filament — the same geometry as the PDF.'}
        </p>
        <SelectField label="Printer bed" value={bedId} onValueChange={onBedChange}>
          {PRINTER_BEDS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </SelectField>
        <Disclosure summary="Plate dimensions" size="sm" contentClassName="grid grid-cols-2 gap-3">
          <NumberField
            label="Quiet border"
            value={stlOptions.borderMm}
            min={5}
            max={40}
            step={1}
            suffix="mm"
            onChange={(borderMm) => onPatchStl({ borderMm })}
          />
          <NumberField
            label="Base thickness"
            value={stlOptions.baseThicknessMm}
            min={2}
            max={10}
            step={0.5}
            suffix="mm"
            onChange={(baseThicknessMm) => onPatchStl({ baseThicknessMm })}
          />
          <NumberField
            label="Raised pads"
            value={stlOptions.padReliefMm}
            min={0.2}
            max={1.2}
            step={0.1}
            suffix="mm"
            onChange={(padReliefMm) => onPatchStl({ padReliefMm })}
          />
          {!charuco && (
            <div className="flex items-end pb-1">
              <Checkbox
                label="Invert raised squares"
                checked={stlOptions.invertParity}
                onChange={(invertParity) => onPatchStl({ invertParity })}
              />
            </div>
          )}
        </Disclosure>
        {stlUnavailableReason ? (
          <Alert tone="warning">{stlUnavailableReason}</Alert>
        ) : (
          bedFit &&
          (!bedFit.fits || bedFit.rotated) && (
            <Alert tone={bedFit.fits ? 'info' : 'warning'}>{bedFit.message}</Alert>
          )
        )}
        <div className="mt-auto flex flex-wrap gap-2">
          <Button
            variant="primary"
            icon={<Download className="size-4" aria-hidden />}
            onClick={() => onDownloadStl('combined')}
            loading={busy === 'combined'}
            disabled={!geometry || !bedFit?.fits || specHasErrors}
            className="flex-1"
          >
            Download STL
          </Button>
          <Button
            variant="secondary"
            onClick={onDownloadPrusa3mf}
            loading={busy === '3mf'}
            disabled={!geometry || !bedFit?.fits || specHasErrors}
            title="PrusaSlicer project: base on extruder 1, raised pattern on extruder 2"
          >
            PrusaSlicer 3MF
          </Button>
          <Button
            variant="secondary"
            onClick={() => onDownloadStl('base')}
            loading={busy === 'base'}
            disabled={!geometry || specHasErrors}
          >
            Base
          </Button>
          <Button
            variant="secondary"
            onClick={() => onDownloadStl('pads')}
            loading={busy === 'pads'}
            disabled={!geometry || specHasErrors}
          >
            Pads
          </Button>
        </div>
        <p className="text-xs leading-5 text-ink-faint">
          PrusaSlicer 3MF is a 2-color project: base on extruder 1, raised pattern on extruder 2.
        </p>
      </div>
    </div>
  );
}

function SheetOutputPanel({
  spec,
  charuco,
  printMode,
  onPrintModeChange,
  pdfOptions,
  onPatchPdf,
  pdfFit,
  activePreview,
  geometry,
  effectiveStlOptions,
  stlOptions,
  onPatchStl,
  bedId,
  onBedChange,
  bedFit,
  stlUnavailableReason,
  busy,
  specHasErrors,
  canPrintPdf,
  onDownloadPdf,
  onDownloadStl,
  onDownloadPrusa3mf,
  displayWidth,
  displayHeight,
  displayDepth,
}: {
  spec: TargetSpec;
  charuco: boolean;
  printMode: PrintMode;
  onPrintModeChange: (mode: PrintMode) => void;
  pdfOptions: PdfSheetOptions;
  onPatchPdf: (patch: Partial<PdfSheetOptions>) => void;
  pdfFit: ReturnType<typeof describePdfFit>;
  activePreview: RenderedPreview | null;
  geometry: SheetGeometry | null;
  effectiveStlOptions: StlSheetOptions;
  stlOptions: StlSheetOptions;
  onPatchStl: (patch: Partial<StlSheetOptions>) => void;
  bedId: string;
  onBedChange: (bedId: string) => void;
  bedFit: ReturnType<typeof checkBedFit> | null;
  stlUnavailableReason: string | null;
  busy: 'pdf' | StlPart | '3mf' | null;
  specHasErrors: boolean;
  canPrintPdf: boolean;
  onDownloadPdf: () => void;
  onDownloadStl: (part: StlPart) => void;
  onDownloadPrusa3mf: () => void;
  displayWidth: number;
  displayHeight: number;
  displayDepth: number;
}) {
  return (
    <Panel padded={false} className="flex flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/60 bg-paper/50 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          {printMode === 'paper' ? (
            <FileText className="size-5 shrink-0 text-ink-soft" aria-hidden />
          ) : (
            <Box className="size-5 shrink-0 text-accent" aria-hidden />
          )}
          <h3 className="text-lg font-semibold tracking-[-0.02em] text-ink">
            {printMode === 'paper' ? 'Print a PDF sheet' : 'Print an STL plate'}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {printMode === 'paper' ? (
            <Badge tone={pdfFit.fits ? 'signal' : 'amber'}>{pdfFit.fits ? 'Fits page' : 'Does not fit'}</Badge>
          ) : (
            <Badge tone={geometry && bedFit?.fits ? 'signal' : 'amber'}>
              {!geometry ? (charuco ? 'Unavailable' : 'Too large') : bedFit?.fits ? 'Fits bed' : 'Too large'}
            </Badge>
          )}
          <SegmentedControl
            ariaLabel="Print format"
            value={printMode}
            onChange={onPrintModeChange}
            size="sm"
            options={[
              { id: 'paper', label: '2D · Paper', icon: FileText },
              { id: 'plate', label: '3D · Printer', icon: Box },
            ]}
          />
        </div>
      </div>

      {printMode === 'paper' ? (
        <PaperOutput
          spec={spec}
          pdfOptions={pdfOptions}
          onPatchPdf={onPatchPdf}
          pdfFit={pdfFit}
          activePreview={activePreview}
          busy={busy}
          canDownload={canPrintPdf}
          onDownload={onDownloadPdf}
        />
      ) : (
        <PlateOutput
          spec={spec}
          charuco={charuco}
          stlOptions={stlOptions}
          onPatchStl={onPatchStl}
          bedId={bedId}
          onBedChange={onBedChange}
          bedFit={bedFit}
          geometry={geometry}
          effectiveStlOptions={effectiveStlOptions}
          stlUnavailableReason={stlUnavailableReason}
          busy={busy}
          specHasErrors={specHasErrors}
          onDownloadStl={onDownloadStl}
          onDownloadPrusa3mf={onDownloadPrusa3mf}
          displayWidth={displayWidth}
          displayHeight={displayHeight}
          displayDepth={displayDepth}
        />
      )}
    </Panel>
  );
}

function PrintingNotes({ charuco }: { charuco: boolean }) {
  return (
    <Disclosure summary="3D printing notes" className="text-xs text-ink-mute" contentClassName="mt-2">
      <ul className="grid gap-1.5 leading-5 sm:grid-cols-2">
        <li>
          <strong className="text-ink-soft">Single extruder:</strong> print the combined STL and swap filament at the
          base height.
        </li>
        <li>
          <strong className="text-ink-soft">Multi-material:</strong> print Base and Pads separately and keep the same
          orientation.
        </li>
        <li>
          <strong className="text-ink-soft">Surface:</strong> matte filament, no ironing, flat with solid infill.
        </li>
        {charuco ? (
          <li>
            <strong className="text-ink-soft">Markers:</strong> keep markers at 75% of the square so AprilTag modules
            print cleanly.
          </li>
        ) : (
          <li>
            <strong className="text-ink-soft">Scale:</strong> measure ten squares, divide by ten, and enter the true
            square size.
          </li>
        )}
      </ul>
    </Disclosure>
  );
}

export function TargetsPage({ onContinue }: { onContinue?: () => void } = {}) {
  const { workspace, dispatch } = useWorkspace();
  const engine = useVisionEngine();
  const spec = workspace.targetSpec;
  const charuco = isCharuco(spec);
  const specErrors = useMemo(() => validateTargetSpec(spec), [spec]);

  const sheet = useTargetSheetOptions();
  const { activePreview, previewError } = useCharucoSheetPreview(spec, engine);
  const { geometry, effectiveStlOptions, stlUnavailableReason } = useTargetGeometry({
    spec,
    stlOptions: sheet.stlOptions,
    activePreview,
    previewError,
    engineStatus: engine.state.status,
  });
  const downloads = useTargetDownloads({
    spec,
    pdfOptions: sheet.pdfOptions,
    geometry,
    stlUnavailableReason,
    engine,
  });
  const change = useTargetChangeRequest({
    workspace,
    dispatch,
    applyChangeOptions: sheet.applyChangeOptions,
    clearDownloadFeedback: downloads.clearDownloadFeedback,
  });

  const bed = PRINTER_BEDS.find((item) => item.id === sheet.bedId) ?? PRINTER_BEDS[0]!;
  const pdfFit = useMemo(() => describePdfFit(spec, sheet.pdfOptions), [spec, sheet.pdfOptions]);
  const bedFit = geometry ? checkBedFit(geometry.totalWidthMm, geometry.totalHeightMm, bed) : null;
  const presets = charuco ? CHARUCO_PRESETS : CHECKERBOARD_PRESETS;
  const activePresetId = presets.find((preset) => targetLabel(preset.spec) === targetLabel(spec))?.id ?? null;

  const applyPreset = (preset: Preset) => {
    change.requestChange(preset.spec, { pdf: preset.pdf, stl: preset.stl, bedId: preset.bedId });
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
    change.requestChange(preset.spec, { pdf: preset.pdf, stl: preset.stl, bedId: preset.bedId, name });
  };

  const patchCheckerboard = (patch: Partial<Pick<CheckerboardSpec, 'innerCols' | 'innerRows'>>) => {
    if (!isCheckerboard(spec)) return;
    change.requestChange({ ...spec, ...patch });
  };

  const patchCharuco = (
    patch: Partial<Pick<CharucoSpec, 'squaresX' | 'squaresY' | 'squareSizeMm' | 'markerSizeMm'>>,
  ) => {
    if (!isCharuco(spec)) return;
    change.requestChange({ ...spec, ...patch });
  };

  const cols = squareColumns(spec);
  const rows = squareRows(spec);
  const totalCorners = innerCornerCount(spec);
  const patternWidth = boardWidthMm(spec);
  const patternHeight = boardHeightMm(spec);
  const displayWidth = geometry?.totalWidthMm ?? patternWidth + Math.max(0, sheet.stlOptions.borderMm) * 2;
  const displayHeight = geometry?.totalHeightMm ?? patternHeight + Math.max(0, sheet.stlOptions.borderMm) * 2;
  const displayDepth = sheet.stlOptions.baseThicknessMm + sheet.stlOptions.padReliefMm;
  const specHasErrors = specErrors.length > 0;
  const canPrintPdf = pdfFit.fits && !specHasErrors && !(charuco && engine.state.status !== 'ready');

  return (
    <div className="mx-auto w-full max-w-[70rem] space-y-5">
      <SectionHeading
        title="Pick a target. Print it flat, or print it in 3D."
        actions={
          <Button
            variant="primary"
            iconAfter={<ArrowRight className="size-4" aria-hidden />}
            onClick={() => {
              dispatch({ type: 'setStep', step: 'capture' });
              onContinue?.();
            }}
            disabled={specHasErrors}
          >
            Continue to capture
          </Button>
        }
      >
        Make one sheet and reuse it with every camera you calibrate. One geometry drives both the PDF sheet and the 3D
        plate.
      </SectionHeading>

      <TargetSetupPanel
        charuco={charuco}
        spec={spec}
        specErrors={specErrors}
        presets={presets}
        activePresetId={activePresetId}
        onSwitchKind={switchKind}
        onApplyPreset={applyPreset}
        onPatchCheckerboard={patchCheckerboard}
        onPatchCharuco={patchCharuco}
        onRequestChange={(next) => change.requestChange(next)}
        cols={cols}
        rows={rows}
        totalCorners={totalCorners}
        patternWidth={patternWidth}
        patternHeight={patternHeight}
      />

      <SheetOutputPanel
        spec={spec}
        charuco={charuco}
        printMode={sheet.printMode}
        onPrintModeChange={sheet.setPrintMode}
        pdfOptions={sheet.pdfOptions}
        onPatchPdf={sheet.patchPdfOptions}
        pdfFit={pdfFit}
        activePreview={activePreview}
        geometry={geometry}
        effectiveStlOptions={effectiveStlOptions}
        stlOptions={sheet.stlOptions}
        onPatchStl={sheet.patchStlOptions}
        bedId={sheet.bedId}
        onBedChange={sheet.setBedId}
        bedFit={bedFit}
        stlUnavailableReason={stlUnavailableReason}
        busy={downloads.busy}
        specHasErrors={specHasErrors}
        canPrintPdf={canPrintPdf}
        onDownloadPdf={() => void downloads.downloadPdf()}
        onDownloadStl={downloads.downloadStl}
        onDownloadPrusa3mf={downloads.downloadPrusa3mf}
        displayWidth={displayWidth}
        displayHeight={displayHeight}
        displayDepth={displayDepth}
      />

      {(downloads.downloadNote || downloads.downloadError) && (
        <Alert
          tone={downloads.downloadError ? 'danger' : 'success'}
          icon={downloads.downloadError ? <Info className="size-4" /> : <Check className="size-4" />}
        >
          {downloads.downloadError ?? downloads.downloadNote}
        </Alert>
      )}

      {sheet.printMode === 'plate' && <PrintingNotes charuco={charuco} />}

      <ConfirmDialog
        open={change.pendingChange !== null}
        title="Change the calibration target?"
        description={`This replaces the current target and removes the ${workspace.images.length} captured image${workspace.images.length === 1 ? '' : 's'} and the current solve, because their detected points no longer match the new target. Saved calibrations stay in your library.`}
        confirmLabel="Change target & clear captures"
        onClose={change.cancelPending}
        onConfirm={change.confirmPending}
      />
    </div>
  );
}
