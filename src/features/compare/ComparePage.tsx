import { useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode, type RefObject } from 'react';
import { RevealHandle } from '@/components/ui/RevealHandle';
import {
  AlertTriangle,
  ArrowLeft,
  Columns2,
  ChevronsLeftRight,
  Camera,
  CameraOff,
  Check,
  Download,
  FlipHorizontal2,
  ImagePlus,
  Info,
  Minus,
  Plus,
  ScanLine,
  Video,
} from 'lucide-react';
import { Alert, Badge, Button, EmptyState, Panel, SectionHeading, Spinner } from '@/components/ui/primitives';
import { Checkbox, SelectField, Slider } from '@/components/ui/forms';
import { EngineStatus } from '@/components/app/EngineStatus';
import { SegmentedControl, type SegmentedOption } from '@/components/ui/segmented-control';
import { useWorkspace } from '@/app/WorkspaceContext';
import { useVisionEngine } from '@/lib/opencv/useVisionEngine';
import type { CameraSnapshot } from '@/lib/camera/CameraController';
import { formatNumber } from '@/lib/format';
import { targetLabel } from '@/features/targets/target';
import { cn } from '@/lib/cn';
import type { CalibrationResult } from '@/features/calibrate/calibration';
import type { CapturedImage } from '@/features/capture/capture';
import {
  useAfterBitmapPaint,
  useCompareDownload,
  useCompareSources,
  useCompareView,
  useDistortionSettings,
  useLiveCompare,
  useStillUndistortion,
  type CompareSource,
} from './useCompare';
import { CodeExamples } from './CodeExamples';

const SOURCE_TABS: readonly SegmentedOption<CompareSource>[] = [
  { id: 'calibration', label: 'Calibration photo', icon: ScanLine },
  { id: 'test', label: 'Test photo', icon: ImagePlus },
  { id: 'live', label: 'Live camera', icon: Video },
];

function CompareEmptyState({ onCapture }: { onCapture: () => void }) {
  return (
    <div className="space-y-6">
      <SectionHeading title="See the lens distortion disappear." />
      <Panel>
        <EmptyState
          icon={<FlipHorizontal2 className="size-5" aria-hidden />}
          title="No calibration to compare yet"
          action={
            <Button variant="primary" onClick={onCapture}>
              Capture calibration photos
            </Button>
          }
        >
          Calibrate a camera first, then come back here to compare original and undistorted photos side by side, on a
          test photo or on the live camera feed.
        </EmptyState>
      </Panel>
    </div>
  );
}

function CalibrationPickerPanel({
  calibration,
  calibrations,
  selectedValue,
  onSelectionChange,
}: {
  calibration: CalibrationResult;
  calibrations: CalibrationResult[];
  selectedValue: string;
  onSelectionChange: (value: string) => void;
}) {
  if (calibrations.length === 0) return null;
  return (
    <div className="w-full min-w-0 sm:w-96">
        <SelectField
          label="Calibration in use"
          value={selectedValue}
          onValueChange={onSelectionChange}
        >
          {calibrations.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} · {formatNumber(item.rmsReprojectionError, 2)} px RMS · {item.model}
            </option>
          ))}
        </SelectField>
      <p className="mt-1.5 text-xs text-ink-mute">{targetLabel(calibration.target)} · {calibration.imageSize.width} × {calibration.imageSize.height} px</p>
    </div>
  );
}

function CalibrationPhotoPicker({
  calPhotos,
  selectedPhotoId,
  onSelect,
}: {
  calPhotos: CapturedImage[];
  selectedPhotoId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <SelectField
      aria-label="Calibration photo"
      value={selectedPhotoId ?? ''}
      onValueChange={onSelect}
      className="h-9 min-w-[12rem] max-w-[18rem] rounded-lg text-xs"
    >
      {calPhotos.map((image, index) => (
        <option key={image.id} value={image.id}>
          {String(index + 1).padStart(2, '0')} · {image.name}
        </option>
      ))}
    </SelectField>
  );
}

function TestPhotoControls({
  hasTestBlob,
  testName,
  onChoose,
}: {
  hasTestBlob: boolean;
  testName: string | null;
  onChoose: () => void;
}) {
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        icon={<ImagePlus className="size-3.5" aria-hidden />}
        onClick={onChoose}
      >
        {hasTestBlob ? 'Choose another photo' : 'Choose photo'}
      </Button>
      {testName && <span className="max-w-[14rem] truncate text-xs text-ink-mute">{testName}</span>}
    </>
  );
}

function LiveCameraControls({
  cameraSnapshot,
  liveRectifierActive,
  onStart,
  onStop,
}: {
  cameraSnapshot: CameraSnapshot;
  liveRectifierActive: boolean;
  onStart: () => void;
  onStop: () => void;
}) {
  if (cameraSnapshot.status === 'connected') {
    return (
      <>
        <span className="inline-flex items-center gap-1.5 text-xs text-accent">
          <span className="size-1.5 animate-pulse rounded-full bg-accent-bright" />
          {liveRectifierActive ? 'Live undistortion running' : 'Camera connected'}
        </span>
        <Button variant="ghost" size="sm" onClick={onStop}>
          Stop camera
        </Button>
      </>
    );
  }
  return (
    <Button
      variant="secondary"
      size="sm"
      icon={<Camera className="size-3.5" aria-hidden />}
      loading={cameraSnapshot.status === 'requesting'}
      onClick={onStart}
    >
      Start camera
    </Button>
  );
}

function SourceStatus({
  source,
  selectedPhoto,
  testBlob,
  liveSize,
  liveRectifierActive,
}: {
  source: CompareSource;
  selectedPhoto: CapturedImage | null;
  testBlob: Blob | null;
  liveSize: { width: number; height: number } | null;
  liveRectifierActive: boolean;
}) {
  let text: string;
  if (source === 'calibration') {
    text = selectedPhoto
      ? `${selectedPhoto.width} × ${selectedPhoto.height} px original`
      : 'No calibration photos left in this workspace';
  } else if (source === 'test') {
    text = testBlob
      ? 'Original photo on the left, corrected on the right'
      : 'Pick a photo with the same aspect ratio';
  } else {
    text = liveSize
      ? `Camera ${liveSize.width} × ${liveSize.height} px`
      : liveRectifierActive
        ? 'Live preview'
        : 'Processing at up to 1280 px';
  }
  return <span className="ml-auto text-xs text-ink-faint">{text}</span>;
}

function BeforeStageContent({
  source,
  beforeUrl,
  frameTransform,
  cameraSnapshot,
  liveVideoRef,
  onVideoSize,
  onChooseTestPhoto,
  onStartCamera,
}: {
  source: CompareSource;
  beforeUrl: string | null;
  frameTransform: CSSProperties;
  cameraSnapshot: CameraSnapshot;
  liveVideoRef: RefObject<HTMLVideoElement | null>;
  onVideoSize: (size: { width: number; height: number }) => void;
  onChooseTestPhoto: () => void;
  onStartCamera: () => void;
}) {
  if (source === 'calibration') {
    return beforeUrl ? (
      <img
        src={beforeUrl}
        alt="Original calibration source"
        className="max-h-full max-w-full object-contain"
        draggable={false}
        style={frameTransform}
      />
    ) : null;
  }
  if (source === 'test') {
    if (beforeUrl) {
      return (
        <img
          src={beforeUrl}
          alt="Original test source"
          className="max-h-full max-w-full object-contain"
          draggable={false}
          style={frameTransform}
        />
      );
    }
    return (
      <div className="flex max-w-xs flex-col items-center gap-3 px-6 text-center">
        <span className="grid size-11 place-items-center rounded-lg bg-paper-deep text-accent">
          <ImagePlus className="size-5" aria-hidden />
        </span>
        <p className="text-sm font-medium text-ink-soft">Add a test photo</p>
        <p className="text-xs leading-5 text-ink-faint">
          Any photo from the same camera and aspect ratio works — a room with straight edges shows the correction best.
        </p>
        <Button
          variant="secondary"
          size="sm"
          icon={<ImagePlus className="size-3.5" aria-hidden />}
          onClick={onChooseTestPhoto}
        >
          Choose photo
        </Button>
      </div>
    );
  }
  if (cameraSnapshot.status === 'connected') {
    return (
      <video
        aria-label="Original live camera frame"
        ref={liveVideoRef}
        className="max-h-full max-w-full object-contain"
        style={frameTransform}
        muted
        playsInline
        autoPlay
        onLoadedMetadata={(event) => {
          const video = event.currentTarget;
          if (video.videoWidth && video.videoHeight) {
            onVideoSize({ width: video.videoWidth, height: video.videoHeight });
          }
        }}
      />
    );
  }
  if (cameraSnapshot.status === 'requesting') {
    return (
      <div className="flex flex-col items-center gap-2 px-6 text-center">
        <Spinner className="size-5" />
        <p className="text-sm text-ink-mid">Waiting for camera permission…</p>
      </div>
    );
  }
  return (
    <div className="flex max-w-xs flex-col items-center gap-3 px-6 text-center">
      <span className="grid size-11 place-items-center rounded-lg bg-paper-deep text-accent">
        <CameraOff className="size-5" aria-hidden />
      </span>
      <p className="text-sm font-medium text-ink-soft">
        {cameraSnapshot.error ? cameraSnapshot.error.message : 'Live camera is off'}
      </p>
      <p className="text-xs leading-5 text-ink-faint">
        {cameraSnapshot.error
          ? cameraSnapshot.error.hint
          : 'Start the camera to see the calibration applied to every frame.'}
      </p>
      <Button variant="primary" size="sm" icon={<Video className="size-3.5" aria-hidden />} onClick={onStartCamera}>
        Start camera
      </Button>
    </div>
  );
}

function renderAfterPlaceholder({
  source,
  liveRectifierActive,
  liveError,
  processing,
  sourceBlob,
  processError,
}: {
  source: CompareSource;
  liveRectifierActive: boolean;
  liveError: string | null;
  processing: boolean;
  sourceBlob: Blob | null;
  processError: string | null;
}): ReactNode {
  if (source === 'live') {
    if (!liveRectifierActive && !liveError) {
      return (
        <p className="px-6 text-center text-xs leading-5 text-ink-faint">
          The corrected live feed appears here once the camera is running.
        </p>
      );
    }
    return null;
  }
  if (processing) {
    return (
      <span className="flex items-center gap-2 text-sm text-ink-mid">
        <Spinner className="size-4" /> Correcting photo…
      </span>
    );
  }
  if (!sourceBlob) {
    return (
      <p className="px-6 text-center text-xs leading-5 text-ink-faint">Choose an image to see the corrected result.</p>
    );
  }
  if (processError) {
    return (
      <p className="px-6 text-center text-xs leading-5 text-warn">No corrected image — see the message above.</p>
    );
  }
  return null;
}

function StageFigure({
  tone,
  label,
  meta,
  metaClassName,
  interactive,
  dragging,
  bodyProps,
  split,
  children,
}: {
  tone: 'before' | 'after';
  label: string;
  meta: string;
  metaClassName?: string;
  interactive: boolean;
  dragging: boolean;
  bodyProps?: HTMLAttributes<HTMLDivElement>;
  split?: number;
  children: ReactNode;
}) {
  const isAfter = tone === 'after';
  return (
    <figure
      style={split !== undefined && isAfter ? { clipPath: `inset(0 0 0 ${split}%)` } : undefined}
      className={cn(
        split !== undefined ? 'col-start-1 row-start-1 min-w-0' : 'min-w-0 overflow-hidden rounded-xl border bg-surface/60',
        isAfter ? 'border-accent-bright/30' : 'border-line/70',
      )}
    >
      <figcaption className={split !== undefined ? 'sr-only' : 'flex items-center justify-between gap-2 border-b border-line/60 px-4 py-2.5'}>
        <span className={cn('inline-flex items-center gap-2 text-xs font-semibold', isAfter ? 'text-accent' : 'text-ink-mid')}>
          <span className={cn('size-1.5 rounded-full', isAfter ? 'bg-accent-bright' : 'bg-ink-mute')} /> {label}
        </span>
        <span className={cn('truncate text-xs text-ink-faint', metaClassName)}>{meta}</span>
      </figcaption>
      <div
        className={cn(
          'relative flex items-center justify-center overflow-hidden preview-well [&>img]:size-full [&>canvas]:size-full [&>video]:size-full',
          split !== undefined ? 'h-full' : 'h-[min(62vw,50vh)] min-h-56',
          interactive && (dragging ? 'cursor-grabbing' : 'cursor-grab'),
        )}
        style={{ touchAction: interactive ? 'none' : 'auto' }}
        role={interactive ? 'application' : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-label={interactive ? `${label}: use arrow keys to pan` : undefined}
        {...bodyProps}
      >
        {children}
      </div>
    </figure>
  );
}

function DistortionControls({
  alpha,
  onAlphaChange,
  crop,
  onCropChange,
}: {
  alpha: number;
  onAlphaChange: (value: number) => void;
  crop: boolean;
  onCropChange: (value: boolean) => void;
}) {
  return (
    <div className="space-y-4">
      <Slider
        label="Field of view"
        value={alpha}
        min={0}
        max={1}
        step={0.01}
        onChange={onAlphaChange}
        format={(value) => value.toFixed(2)}
        hint="0 zooms in to avoid black borders. 1 keeps the full view and may show black borders."
      />
      <Checkbox
        label="Crop to valid pixels"
        checked={crop}
        onChange={onCropChange}
        hint="Trim black borders from the corrected image."
      />
    </div>
  );
}

function ViewControls({ view }: { view: ReturnType<typeof useCompareView> }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[0.82rem] font-medium text-ink-soft">Zoom &amp; pan</span>
        <span className="num text-xs text-accent">{view.zoom.toFixed(2)}×</span>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          aria-label="Zoom out"
          onClick={view.zoomOut}
          disabled={view.zoom <= 1}
        >
          <Minus className="size-3.5" aria-hidden />
        </Button>
        <input
          type="range"
          aria-label="Zoom level"
          min={1}
          max={4}
          step={0.05}
          value={view.zoom}
          onChange={(event) => view.setZoomLevel(Number(event.target.value))}
          className="range-field w-full cursor-pointer"
          style={{ '--range-progress': `${((view.zoom - 1) / 3) * 100}%` } as CSSProperties}
        />
        <Button
          variant="secondary"
          size="sm"
          aria-label="Zoom in"
          onClick={view.zoomIn}
          disabled={view.zoom >= 4}
        >
          <Plus className="size-3.5" aria-hidden />
        </Button>
        <Button variant="ghost" size="sm" onClick={view.resetView} disabled={view.canReset}>
          Reset
        </Button>
      </div>
      <p className="text-xs leading-5 text-ink-faint">
        Zoom in, then drag either image or focus it and use the arrow keys. Both images move together.
      </p>
    </div>
  );
}

function CompareActions({
  canDownload,
  onDownload,
  canGoBack,
  onBack,
}: {
  canDownload: boolean;
  onDownload: () => void;
  canGoBack: boolean;
  onBack: () => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="primary"
        icon={<Download className="size-4" aria-hidden />}
        onClick={onDownload}
        disabled={!canDownload}
      >
        Download undistorted
      </Button>
      <Button
        variant="secondary"
        icon={<ArrowLeft className="size-4" aria-hidden />}
        onClick={onBack}
        disabled={!canGoBack}
      >
        Back to results
      </Button>
    </div>
  );
}

function CompareSourceToolbar({
  source,
  onSourceChange,
  sources,
  live,
  liveRectifierActive,
  testInputRef,
  onTestFile,
}: {
  source: CompareSource;
  onSourceChange: (source: CompareSource) => void;
  sources: ReturnType<typeof useCompareSources>;
  live: ReturnType<typeof useLiveCompare>;
  liveRectifierActive: boolean;
  testInputRef: RefObject<HTMLInputElement | null>;
  onTestFile: (file: File | undefined) => void;
}) {
  const chooseTestPhoto = () => testInputRef.current?.click();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl
        ariaLabel="Comparison image source"
        className="max-sm:grid max-sm:w-full max-sm:grid-cols-3 max-sm:rounded-xl max-sm:[&>button]:h-14 max-sm:[&>button]:justify-center max-sm:[&>button]:rounded-lg max-sm:[&>button]:px-1 max-sm:[&_svg]:hidden"
        role="tablist"
        value={source}
        onChange={onSourceChange}
        options={SOURCE_TABS.map((tab) => ({
          ...tab,
          disabled: tab.id === 'calibration' && sources.calPhotos.length === 0,
        }))}
      />

      {source === 'calibration' && sources.calPhotos.length > 0 && (
        <CalibrationPhotoPicker
          calPhotos={sources.calPhotos}
          selectedPhotoId={sources.selectedPhoto?.id ?? null}
          onSelect={sources.setSelectedPhotoId}
        />
      )}

      {source === 'test' && (
        <TestPhotoControls
          hasTestBlob={Boolean(sources.testBlob)}
          testName={sources.testName}
          onChoose={chooseTestPhoto}
        />
      )}
      <input
        ref={testInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          onTestFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />

      {source === 'live' && (
        <LiveCameraControls
          cameraSnapshot={live.cameraSnapshot}
          liveRectifierActive={liveRectifierActive}
          onStart={() => void live.camera.connect()}
          onStop={() => live.camera.stop()}
        />
      )}
      <SourceStatus
        source={source}
        selectedPhoto={sources.selectedPhoto}
        testBlob={sources.testBlob}
        liveSize={live.liveSize}
        liveRectifierActive={liveRectifierActive}
      />
    </div>
  );
}

function CompareStage({
  reveal,
  aspect,
  source,
  beforeUrl,
  frameTransform,
  view,
  live,
  afterCanvasRef,
  afterPlaceholder,
  afterAspect,
  beforeMeta,
  afterMeta,
  onChooseTestPhoto,
  onStartCamera,
}: {
  reveal: boolean;
  aspect: number;
  source: CompareSource;
  beforeUrl: string | null;
  frameTransform: CSSProperties;
  view: ReturnType<typeof useCompareView>;
  live: ReturnType<typeof useLiveCompare>;
  afterCanvasRef: RefObject<HTMLCanvasElement | null>;
  afterPlaceholder: ReactNode;
  afterAspect: number | null;
  beforeMeta: string;
  afterMeta: string;
  onChooseTestPhoto: () => void;
  onStartCamera: () => void;
}) {
  const [split, setSplit] = useState(50);
  return (
    <div className={reveal ? 'preview-well overflow-hidden rounded-xl border border-line/70' : ''}>
    <div className={reveal ? 'relative mx-auto grid select-none overflow-hidden' : 'grid gap-4 md:grid-cols-2'}
      style={reveal ? { aspectRatio: aspect, width: `min(100%, ${aspect * 56}vh)`, gridTemplateRows: 'minmax(0, 1fr)' } : undefined}>
      <StageFigure
        split={reveal ? split : undefined}
        tone="before"
        label="Before · original"
        meta={beforeMeta}
        interactive={view.zoom > 1}
        dragging={view.dragging}
        bodyProps={view.stageTransformHandlers}
      >
        <BeforeStageContent
          source={source}
          beforeUrl={beforeUrl}
          frameTransform={frameTransform}
          cameraSnapshot={live.cameraSnapshot}
          liveVideoRef={live.liveVideoRef}
          onVideoSize={live.setLiveSize}
          onChooseTestPhoto={onChooseTestPhoto}
          onStartCamera={onStartCamera}
        />
      </StageFigure>

      <StageFigure
        split={reveal ? split : undefined}
        tone="after"
        label="After · undistorted"
        meta={afterMeta}
        metaClassName="num"
        interactive={view.zoom > 1}
        dragging={view.dragging}
        bodyProps={view.stageTransformHandlers}
      >
        <canvas
          role="img"
          ref={afterCanvasRef}
          aria-label="Undistorted comparison image"
          className={cn('max-h-full max-w-full object-contain', afterPlaceholder && 'hidden')}
          style={afterAspect ? frameTransform : undefined}
        />
        {afterPlaceholder && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {afterPlaceholder}
          </div>
        )}
      </StageFigure>
      {reveal && !afterPlaceholder && <RevealHandle label="Reveal original or corrected image" split={split} onChange={setSplit} zoomed={view.zoom > 1} />}
    </div>
    </div>
  );
}

export function ComparePage() {
  const { workspace, dispatch, compareCalibration, stale } = useWorkspace();
  const engine = useVisionEngine();
  const availableCalibrations = workspace.savedCalibrations;
  const calibration = compareCalibration;

  const sources = useCompareSources({ workspace, calibration });
  const [layout, setLayout] = useState<'slider' | 'pair'>('slider');
  const distortion = useDistortionSettings();
  const outdated = stale && calibration?.id === workspace.currentResult?.id;
  const engineReady = engine.state.status === 'ready' && !outdated;
  const client = engine.client;
  const afterCanvasRef = useRef<HTMLCanvasElement>(null);

  const still = useStillUndistortion({
    calibration,
    source: sources.source,
    sourceBlob: sources.sourceBlob,
    engineReady,
    client,
    alpha: distortion.alpha,
    crop: distortion.crop,
  });
  useAfterBitmapPaint(still.after, afterCanvasRef);
  const live = useLiveCompare({
    source: sources.source,
    calibration,
    engineReady,
    client,
    alpha: distortion.alpha,
    crop: distortion.crop,
    afterCanvasRef,
  });
  const view = useCompareView(calibration?.id ?? null);
  const download = useCompareDownload({
    source: sources.source,
    selectedPhoto: sources.selectedPhoto,
    testName: sources.testName,
    afterCanvasRef,
    calId: calibration?.id ?? null,
  });
  const testInputRef = useRef<HTMLInputElement>(null);

  const handleTestFile = (file: File | undefined) => {
    if (!file) return;
    download.clearDownloadNote();
    sources.chooseTestFile(file);
  };

  const setCompareSelection = (value: string) => {
    if (workspace.currentResult?.id === value) {
      dispatch({ type: 'setCompareCalibration', calibrationId: null });
    } else {
      dispatch({ type: 'setCompareCalibration', calibrationId: value });
    }
  };

  if (!calibration) {
    return <CompareEmptyState onCapture={() => dispatch({ type: 'setStep', step: 'capture' })} />;
  }

  const selectedCalibrationValue =
    workspace.compareCalibrationId !== calibration.id && workspace.currentResult?.id !== calibration.id
      ? calibration.id
      : workspace.compareCalibrationId ?? workspace.currentResult?.id ?? calibration.id;
  const source = sources.source;
  const liveRectifierActive = source === 'live' && Boolean(live.rectifier);
  const afterInfo = source === 'live' ? live.afterInfo : still.afterInfo;
  const afterAspect = afterInfo ? afterInfo.outputWidth / afterInfo.outputHeight : null;
  const frameTransform = { transform: `translate(${view.pan.x}px, ${view.pan.y}px) scale(${view.zoom})` };
  const errorMessage = still.processError ?? live.liveError;
  const afterPlaceholder = renderAfterPlaceholder({
    source,
    liveRectifierActive,
    liveError: live.liveError,
    processing: still.processing,
    sourceBlob: sources.sourceBlob,
    processError: still.processError,
  });
  const beforeMeta =
    source === 'test' && sources.testName
      ? sources.testName
      : source === 'live'
        ? 'Raw camera frame'
        : sources.selectedPhoto?.name ?? 'Original';
  const afterMeta = afterInfo
    ? `${afterInfo.outputWidth} × ${afterInfo.outputHeight} px`
    : source === 'live' && live.liveFrames > 0
      ? `${live.liveFrames} frames`
      : 'Waiting';
  const canDownload = source !== 'live' ? Boolean(still.after) && !still.processing : liveRectifierActive && live.liveFrames > 0;

  return (
    <div className="space-y-6">
      <SectionHeading
        title="Compare the correction"
        actions={<CalibrationPickerPanel
        calibration={calibration}
        calibrations={availableCalibrations}
        selectedValue={selectedCalibrationValue}
        onSelectionChange={setCompareSelection}
      />}
      >
        Check straight lines near the edges. Use the same camera, zoom and focus as your calibration photos.
      </SectionHeading>

      <EngineStatus engine={engine} />
      {outdated ? (
        <Alert tone="warning" title="This calibration is out of date" action={
          <Button onClick={() => dispatch({ type: 'setStep', step: 'calibrate' })}>Go to Calibrate</Button>
        }>
          Your photos or settings changed. Update the calibration or select a different saved result.
        </Alert>
      ) : <Panel className="min-w-0 space-y-4 max-sm:p-3">
        <CompareSourceToolbar
          source={source}
          onSourceChange={(next) => {
            sources.setSource(next);
            download.clearDownloadNote();
          }}
          sources={sources}
          live={live}
          liveRectifierActive={liveRectifierActive}
          testInputRef={testInputRef}
          onTestFile={handleTestFile}
        />

        {errorMessage && (
          <Alert tone="warning" icon={<AlertTriangle className="size-4" />} title="Could not show the corrected image">
            {errorMessage}
          </Alert>
        )}
        {source === 'live' && live.cameraSnapshot.settingsWarning && <Alert tone="warning">{live.cameraSnapshot.settingsWarning}</Alert>}
        {source === 'test' && (
          <p className="flex items-start gap-2 text-xs leading-5 text-ink-faint">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Use a photo from the same camera and aspect ratio. Straight edges make the correction easiest to see.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone="signal">{source === 'live' ? 'Live video' : 'Still image'}</Badge>
          <SegmentedControl<'slider' | 'pair'> ariaLabel="Comparison layout" size="sm" value={layout} onChange={setLayout} options={[
            { id: 'slider', label: 'Slider', icon: ChevronsLeftRight },
            { id: 'pair', label: 'Side by side', icon: Columns2 },
          ]} />
        </div>
        <CompareStage
          reveal={layout === 'slider' && !errorMessage && (source === 'live' ? liveRectifierActive : !!sources.beforeUrl)}
          aspect={calibration.imageSize.width / calibration.imageSize.height}
          source={source}
          beforeUrl={sources.beforeUrl}
          frameTransform={frameTransform}
          view={view}
          live={live}
          afterCanvasRef={afterCanvasRef}
          afterPlaceholder={afterPlaceholder}
          afterAspect={afterAspect}
          beforeMeta={beforeMeta}
          afterMeta={afterMeta}
          onChooseTestPhoto={() => testInputRef.current?.click()}
          onStartCamera={() => void live.camera.connect()}
        />

        <div className="grid gap-5 rounded-xl border border-line/70 bg-paper/45 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
          <DistortionControls
            alpha={distortion.alpha}
            onAlphaChange={distortion.setAlpha}
            crop={distortion.crop}
            onCropChange={distortion.setCrop}
          />
          <ViewControls view={view} />
          <CompareActions
            canDownload={canDownload}
            onDownload={download.downloadAfter}
            canGoBack={workspace.currentResult?.id === calibration.id}
            onBack={() => dispatch({ type: 'setStep', step: 'calibrate' })}
          />
        </div>
        {download.downloadNote && (
          <Alert tone="success" icon={<Check className="size-4" aria-hidden />}>
            {download.downloadNote}
          </Alert>
        )}
      </Panel>}

      <CodeExamples calibration={calibration} alpha={distortion.alpha} />
    </div>
  );
}
