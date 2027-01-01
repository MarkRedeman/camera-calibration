import { useRef, useState, type DragEvent, type RefObject } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CameraOff,
  Check,
  ImagePlus,
  RotateCcw,
  ScanLine,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { Alert, Badge, Button, Kbd, Panel, SectionHeading, Spinner, StatusDot } from '@/components/ui/primitives';
import { Checkbox, SelectField } from '@/components/ui/forms';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useWorkspace } from '@/app/WorkspaceContext';
import { useVisionEngine } from '@/lib/opencv/useVisionEngine';
import type { CameraSnapshot } from '@/lib/camera/CameraController';
import type { CapturedImage, RejectedImport } from '@/features/capture/capture';
import type { TargetSpec } from '@/features/targets/target';
import { isCheckerboard, targetSummary } from '@/features/targets/target';
import {
  CornerOverlay,
  CoverageGrid,
  QualityNotes,
  ReviewStage,
  Thumbnail,
} from './CaptureParts';
import { useCamera } from './useCamera';
import type { CoverageCell } from './pose';
import {
  useCaptureImport,
  useCaptureProgress,
  useCaptureStage,
  useLiveCapture,
  useLiveDetection,
  type LiveDetection,
  type ShotCheck,
} from './useCapture';

function ImportAlert({
  importError,
  rejects,
  onDismiss,
}: {
  importError: string | null;
  rejects: RejectedImport[];
  onDismiss: () => void;
}) {
  if (!importError && rejects.length === 0) return null;
  return (
    <Alert
      tone={importError ? 'danger' : 'warning'}
      icon={<AlertTriangle className="size-4" />}
      title={importError ?? `${rejects.length} image${rejects.length === 1 ? '' : 's'} were not added`}
      action={
        <Button variant="ghost" size="sm" onClick={onDismiss} aria-label="Dismiss import messages">
          <X className="size-4" aria-hidden />
        </Button>
      }
    >
      {importError ? (
        <p>{importError}</p>
      ) : (
        <ul className="space-y-1">
          {rejects.slice(0, 4).map((reject) => (
            <li key={`${reject.name}-${reject.reason}`}>
              <span className="font-medium text-ink">{reject.name}:</span> {reject.reason}
            </li>
          ))}
          {rejects.length > 4 && <li>…and {rejects.length - 4} more.</li>}
        </ul>
      )}
    </Alert>
  );
}

function LivePreview({
  videoRef,
  videoAspect,
  live,
  spec,
  autoCapture,
  onVideoDimensions,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  videoAspect: number;
  live: LiveDetection | null;
  spec: TargetSpec;
  autoCapture: boolean;
  onVideoDimensions: (width: number, height: number) => void;
}) {
  return (
    <div className="flex w-full items-center justify-center p-3 sm:p-5">
      <div
        className="relative overflow-hidden rounded-md bg-black shadow-[0_20px_50px_-25px_rgba(0,0,0,0.9)]"
        style={{ width: `min(100%, calc(58vh * ${videoAspect}))`, aspectRatio: `${videoAspect}` }}
      >
        <video
          ref={videoRef}
          className="absolute inset-0 h-full w-full object-contain"
          muted
          playsInline
          autoPlay
          onLoadedMetadata={(event) => {
            const video = event.currentTarget;
            onVideoDimensions(video.videoWidth, video.videoHeight);
          }}
        />
        {live?.found && (
          <CornerOverlay
            corners={live.corners}
            width={live.width}
            height={live.height}
            grid={isCheckerboard(spec) ? { cols: spec.innerCols, rows: spec.innerRows } : undefined}
          />
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md ${
              live?.found
                ? 'border-accent-bright/40 bg-surface/90 text-accent'
                : 'border-line/70 bg-surface/85 text-ink-soft'
            }`}
          >
            {live?.found ? <Check className="size-3.5" aria-hidden /> : <ScanLine className="size-3.5" aria-hidden />}
            {live?.found
              ? `Board found · ${live.count} corner${live.count === 1 ? '' : 's'}`
              : isCheckerboard(spec)
                ? 'Looking for the checkerboard…'
                : 'Looking for ChArUco markers…'}
          </span>
          {autoCapture && (
            <span className="inline-flex items-center gap-2 rounded-full border border-warn/30 bg-surface/90 px-3 py-1.5 text-xs font-medium text-warn backdrop-blur-md">
              <span className="size-1.5 animate-pulse rounded-full bg-warn" /> Hands-free on
            </span>
          )}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-3">
          <span className="rounded-full border border-line/70 bg-surface/85 px-3 py-1.5 text-xs text-ink-soft backdrop-blur-md">
            {autoCapture
              ? 'Hold the board steady to capture automatically'
              : 'Tilt the board and move it into the frame corners'}
          </span>
        </div>
      </div>
    </div>
  );
}

function CameraOffPrompt({
  error,
  onConnect,
  onChoosePhotos,
}: {
  error: CameraSnapshot['error'];
  onConnect: () => void;
  onChoosePhotos: () => void;
}) {
  return (
    <div className="flex max-w-md flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-lg bg-paper-deep text-accent">
        <CameraOff className="size-5" aria-hidden />
      </span>
      <div>
        <p className="font-semibold text-ink">{error ? error.message : 'Bring your own camera'}</p>
        <p className="mt-1.5 text-sm leading-6 text-ink-mute">
          {error
            ? error.hint
            : 'Connect a webcam, or add photos you have already taken with your phone or camera.'}
        </p>
      </div>
      <div className="mt-1 flex flex-wrap justify-center gap-2">
        <Button variant="primary" icon={<Camera className="size-4" aria-hidden />} onClick={onConnect}>
          {error ? 'Try camera again' : 'Enable camera'}
        </Button>
        <Button variant="secondary" icon={<ImagePlus className="size-4" aria-hidden />} onClick={onChoosePhotos}>
          Add photos
        </Button>
      </div>
    </div>
  );
}

function PermissionPrompt() {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-lg bg-accent-soft/70 text-accent">
        <Spinner className="size-5" />
      </span>
      <div>
        <p className="font-semibold text-ink">Waiting for camera permission…</p>
        <p className="mt-1 max-w-sm text-sm leading-6 text-ink-mute">
          Allow camera access in the browser prompt. You can also add photos from disk at any time.
        </p>
      </div>
    </div>
  );
}

function StageHeader({
  viewingLive,
  snapshot,
  activeDeviceLabel,
  importing,
  engineReady,
  fileInputRef,
  onSwitchCamera,
  onReconnect,
  onChoosePhotos,
  onFileInput,
}: {
  viewingLive: boolean;
  snapshot: CameraSnapshot;
  activeDeviceLabel: string;
  importing: boolean;
  engineReady: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onSwitchCamera: (deviceId: string) => void;
  onReconnect: () => void;
  onChoosePhotos: () => void;
  onFileInput: (files: FileList | null) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line/60 px-4 py-3">
      <span className="flex items-center gap-2 text-sm font-semibold text-ink">
        {viewingLive ? (
          <Video className="size-4 text-accent" aria-hidden />
        ) : (
          <ScanLine className="size-4 text-accent" aria-hidden />
        )}
        {viewingLive ? 'Live camera' : 'Photo review'}
      </span>
      {snapshot.status === 'connected' && viewingLive && (
        <span className="hidden items-center gap-2 rounded-full border border-line/70 bg-paper/60 px-2.5 py-1 text-xs text-ink-mute sm:inline-flex">
          <StatusDot tone="signal" pulse /> {activeDeviceLabel}
        </span>
      )}
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {snapshot.devices.length > 1 && snapshot.status === 'connected' && (
          <SelectField
            aria-label="Choose camera"
            value={snapshot.activeDeviceId ?? ''}
            onValueChange={onSwitchCamera}
            className="h-8 min-w-[8.5rem] max-w-[13rem] rounded-lg py-0 text-xs"
          >
            {snapshot.devices.map((device) => (
              <option key={device.deviceId} value={device.deviceId}>
                {device.label}
              </option>
            ))}
          </SelectField>
        )}
        {snapshot.status === 'connected' && (
          <Button
            variant="ghost"
            size="sm"
            icon={<RotateCcw className="size-3.5" aria-hidden />}
            onClick={onReconnect}
            title="Reconnect the camera"
          >
            Reconnect
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          icon={<ImagePlus className="size-3.5" aria-hidden />}
          onClick={onChoosePhotos}
          loading={importing}
          disabled={!engineReady}
        >
          Add photos
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(event) => {
            onFileInput(event.target.files);
            event.target.value = '';
          }}
        />
      </div>
    </div>
  );
}

function StageFooter({
  reviewImage,
  snapshot,
  capturing,
  autoCapture,
  engineReady,
  importing,
  onBackToLive,
  onRemoveReview,
  onCapture,
  onAutoCaptureChange,
}: {
  reviewImage: CapturedImage | null;
  snapshot: CameraSnapshot;
  capturing: boolean;
  autoCapture: boolean;
  engineReady: boolean;
  importing: boolean;
  onBackToLive: () => void;
  onRemoveReview: () => void;
  onCapture: () => void;
  onAutoCaptureChange: (value: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-line/60 px-4 py-3">
      {reviewImage ? (
        <>
          <Button variant="primary" icon={<Video className="size-4" aria-hidden />} onClick={onBackToLive}>
            Back to live camera
          </Button>
          <Button variant="danger" icon={<Trash2 className="size-4" aria-hidden />} onClick={onRemoveReview}>
            Remove photo
          </Button>
          <div className="ml-auto text-right">
            <QualityNotes image={reviewImage} />
            <span className="mt-1 block truncate text-xs text-ink-faint">
              {reviewImage.name} · {reviewImage.width}×{reviewImage.height} · {reviewImage.source}
            </span>
          </div>
        </>
      ) : (
        <>
          <Button
            variant="primary"
            size="lg"
            icon={<Camera className="size-4" aria-hidden />}
            onClick={onCapture}
            loading={capturing}
            disabled={snapshot.status !== 'connected' || !engineReady || importing}
            className="min-w-36"
          >
            Capture photo
            <Kbd>Space</Kbd>
          </Button>
          <Checkbox
            label="Hands-free capture"
            checked={autoCapture}
            onChange={onAutoCaptureChange}
            disabled={snapshot.status !== 'connected'}
            hint="Steady board + new position"
          />
          <span className="ml-auto text-xs text-ink-faint">
            {snapshot.status === 'connected'
              ? 'Still photos at the camera’s highest available resolution'
              : 'Camera not connected'}
          </span>
        </>
      )}
    </div>
  );
}

function CaptureStagePanel({
  reviewImage,
  spec,
  snapshot,
  engineReady,
  importing,
  activeDeviceLabel,
  videoRef,
  fileInputRef,
  videoAspect,
  live,
  autoCapture,
  capturing,
  onSwitchCamera,
  onReconnect,
  onFileInput,
  onChoosePhotos,
  onVideoDimensions,
  onConnect,
  onCapture,
  onAutoCaptureChange,
  onClearReview,
  onRemoveReview,
}: {
  reviewImage: CapturedImage | null;
  spec: TargetSpec;
  snapshot: CameraSnapshot;
  engineReady: boolean;
  importing: boolean;
  activeDeviceLabel: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  videoAspect: number;
  live: LiveDetection | null;
  autoCapture: boolean;
  capturing: boolean;
  onSwitchCamera: (deviceId: string) => void;
  onReconnect: () => void;
  onFileInput: (files: FileList | null) => void;
  onChoosePhotos: () => void;
  onVideoDimensions: (width: number, height: number) => void;
  onConnect: () => void;
  onCapture: () => void;
  onAutoCaptureChange: (value: boolean) => void;
  onClearReview: () => void;
  onRemoveReview: () => void;
}) {
  const viewingLive = !reviewImage;
  return (
    <Panel padded={false} className="overflow-hidden">
      <StageHeader
        viewingLive={viewingLive}
        snapshot={snapshot}
        activeDeviceLabel={activeDeviceLabel}
        importing={importing}
        engineReady={engineReady}
        fileInputRef={fileInputRef}
        onSwitchCamera={onSwitchCamera}
        onReconnect={onReconnect}
        onChoosePhotos={onChoosePhotos}
        onFileInput={onFileInput}
      />

      <div className="relative flex min-h-[22rem] items-center justify-center preview-well sm:min-h-[30rem]">
        {reviewImage ? (
          <ReviewStage image={reviewImage} target={spec} />
        ) : snapshot.status === 'connected' ? (
          <LivePreview
            videoRef={videoRef}
            videoAspect={videoAspect}
            live={live}
            spec={spec}
            autoCapture={autoCapture}
            onVideoDimensions={onVideoDimensions}
          />
        ) : snapshot.status === 'requesting' ? (
          <PermissionPrompt />
        ) : (
          <CameraOffPrompt
            error={snapshot.error}
            onConnect={onConnect}
            onChoosePhotos={onChoosePhotos}
          />
        )}
      </div>

      <StageFooter
        reviewImage={reviewImage}
        snapshot={snapshot}
        capturing={capturing}
        autoCapture={autoCapture}
        engineReady={engineReady}
        importing={importing}
        onBackToLive={onClearReview}
        onRemoveReview={onRemoveReview}
        onCapture={onCapture}
        onAutoCaptureChange={onAutoCaptureChange}
      />
    </Panel>
  );
}

function CapturedViewsPanel({
  images,
  spec,
  importing,
  targetReached,
  demoLoading,
  engineReady,
  reviewImageId,
  onLoadDemo,
  onOpenReview,
  onRemoveImage,
  onClearAll,
}: {
  images: CapturedImage[];
  spec: TargetSpec;
  importing: boolean;
  targetReached: boolean;
  demoLoading: boolean;
  engineReady: boolean;
  reviewImageId: string | null;
  onLoadDemo: () => void;
  onOpenReview: (imageId: string) => void;
  onRemoveImage: (image: CapturedImage) => void;
  onClearAll: () => void;
}) {
  return (
    <Panel className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="eyebrow">Captured views</p>
          <Badge tone={targetReached ? 'signal' : images.length >= 8 ? 'amber' : 'muted'}>
            {images.length} / 15 target
          </Badge>
          {importing && (
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-mute">
              <Spinner className="size-3.5" /> Detecting corners…
            </span>
          )}
        </div>
        {images.length > 0 && (
          <Button variant="ghost" size="sm" icon={<Trash2 className="size-3.5" aria-hidden />} onClick={onClearAll}>
            Clear all
          </Button>
        )}
      </div>
      {images.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-paper/50 px-4 py-7 text-center">
          <p className="text-sm font-medium text-ink-soft">No photos yet</p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-ink-faint">
            {isCheckerboard(spec)
              ? `Capture with the camera or add photos. Each photo is checked for the full ${spec.innerCols} × ${spec.innerRows} inner-corner grid.`
              : 'Capture with the camera or add photos. Photos need at least 6 detected ChArUco corners.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<Sparkles className="size-3.5" aria-hidden />}
              loading={demoLoading}
              disabled={importing || !engineReady}
              onClick={onLoadDemo}
            >
              {isCheckerboard(spec) ? 'Load 18 demo photos' : 'Load ChArUco demo photos'}
            </Button>
            <span className="text-[0.68rem] text-ink-faint">
              {isCheckerboard(spec)
                ? 'Synthetic wide-angle set with known ground truth'
                : 'Synthetic ChArUco set with known ground truth'}
            </span>
          </div>
        </div>
      ) : (
        <div className="scrollbar-thin -mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
          {images.map((image, index) => (
            <Thumbnail
              key={image.id}
              image={image}
              index={index}
              active={reviewImageId === image.id}
              onSelect={() => onOpenReview(image.id)}
              onRemove={() => onRemoveImage(image)}
            />
          ))}
        </div>
      )}
    </Panel>
  );
}

function TargetInUsePanel({
  targetName,
  summary,
  onOpenTarget,
}: {
  targetName: string;
  summary: ReturnType<typeof targetSummary>;
  onOpenTarget?: () => void;
}) {
  return (
    <Panel className="space-y-3" data-testid="capture-target">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-ink-mute">Target in use</p>
          <p className="mt-1 truncate font-semibold text-ink">{targetName || 'Checkerboard'}</p>
          <p className="num mt-1 text-xs text-ink-mute">
            {summary.primary} · {summary.secondary}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onOpenTarget}>
          Change
        </Button>
      </div>
      <p className="text-xs leading-5 text-ink-faint">Changing the target geometry clears the captured photos.</p>
    </Panel>
  );
}

function ShotChecksPanel({
  checks,
  imageCount,
  engineVariant,
}: {
  checks: ShotCheck[];
  imageCount: number;
  engineVariant: 'single' | 'threaded' | null;
}) {
  return (
    <Panel className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink">Shot checks</p>
        {engineVariant && <Badge tone="signal">{engineVariant === 'threaded' ? 'Multi-thread' : 'Single-thread'}</Badge>}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-line-strong">
        <div
          className="h-full rounded-full bg-accent-bright transition-[width] duration-500"
          style={{ width: `${Math.min(100, (imageCount / 15) * 100)}%` }}
        />
      </div>
      <ul className="space-y-2">
        {checks.map((check) => (
          <li key={check.label} className="flex items-start gap-2.5 text-sm">
            <span
              className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border ${
                check.ok ? 'border-accent-bright/50 bg-accent-soft text-accent' : 'border-line-strong text-transparent'
              }`}
            >
              <Check className="size-2.5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className={check.ok ? 'text-ink-soft' : 'text-ink-mid'}>{check.label}</span>
              <span className="mt-0.5 block text-xs text-ink-faint">{check.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function CoveragePanel({ coverage, coveredCells }: { coverage: CoverageCell[]; coveredCells: number }) {
  return (
    <Panel className="space-y-4">
      <div>
        <p className="text-sm font-semibold text-ink">Frame coverage</p>
        <p className="mt-1 text-xs text-ink-mute">Where the board’s centre landed in each photo.</p>
      </div>
      <div className="flex items-center gap-4">
        <CoverageGrid cells={coverage} />
        <div className="space-y-1.5 text-sm text-ink-mid">
          <p className="font-medium text-ink">
            {coveredCells} <span className="font-normal text-ink-mute">of 9 regions</span>
          </p>
          <p className="text-xs leading-5 text-ink-faint">
            Aim for the outer regions. Distortion grows toward the edges.
          </p>
        </div>
      </div>
    </Panel>
  );
}

function DropOverlay() {
  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-paper/85 p-8 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-accent-bright/50 bg-surface/95 px-10 py-8 text-center">
        <ImagePlus className="size-7 text-accent" aria-hidden />
        <p className="text-lg font-semibold">Drop photos to add them</p>
        <p className="text-sm text-ink-mute">The same camera and orientation for every photo, please.</p>
      </div>
    </div>
  );
}

export function CapturePage({ onOpenTarget }: { onOpenTarget?: () => void }) {
  const { workspace, dispatch } = useWorkspace();
  const engine = useVisionEngine();
  const { controller, snapshot, connect, switchTo } = useCamera();
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [confirmClear, setConfirmClear] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const spec = workspace.targetSpec;
  const summary = targetSummary(spec);
  const engineReady = engine.state.status === 'ready';

  const stage = useCaptureStage(workspace.images);
  const importState = useCaptureImport({
    workspace,
    dispatch,
    engine,
    clearReview: stage.clearReview,
  });
  const live = useLiveDetection({
    snapshot,
    viewingLive: stage.viewingLive,
    engine,
    spec,
    videoRef,
  });
  const capture = useLiveCapture({
    controller,
    snapshot,
    videoRef,
    viewingLive: stage.viewingLive,
    images: workspace.images,
    engine,
    importing: importState.importing,
    live,
    addCandidates: importState.addCandidates,
    setImportError: importState.setImportError,
  });
  const progress = useCaptureProgress(workspace.images, spec);

  const activeDeviceLabel =
    snapshot.devices.find((device) => device.deviceId === snapshot.activeDeviceId)?.label ?? 'Camera';
  const engineVariant =
    engine.state.status === 'ready' && engine.state.info ? engine.state.info.variant : null;

  const handleFileInput = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    stage.clearReview();
    void importState.addFiles(Array.from(files));
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length > 0) {
      stage.clearReview();
      void importState.addFiles(files);
    }
  };

  const onChoosePhotos = () => fileInputRef.current?.click();

  const onSwitchCamera = (deviceId: string) => {
    stage.clearReview();
    switchTo(deviceId);
  };

  const onReconnect = () => {
    stage.clearReview();
    connect();
  };

  const onRemoveImage = (image: CapturedImage) => {
    dispatch({ type: 'removeImage', imageId: image.id });
    if (stage.reviewImage?.id === image.id) stage.clearReview();
  };

  const onRemoveReview = () => {
    if (!stage.reviewImage) return;
    dispatch({ type: 'removeImage', imageId: stage.reviewImage.id });
    stage.clearReview();
  };

  return (
    <div
      className="relative space-y-6"
      onDragOver={(event) => {
        event.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragActive(false);
      }}
      onDrop={onDrop}
    >
      <SectionHeading
        title="Photograph the board from every angle."
        actions={
          <Button
            variant="primary"
            iconAfter={<ArrowRight className="size-4" aria-hidden />}
            onClick={() => dispatch({ type: 'setStep', step: 'calibrate' })}
            disabled={workspace.images.length < 4}
          >
            {workspace.images.length < 4
              ? `Add ${4 - workspace.images.length} more to solve`
              : 'Continue to calibration'}
          </Button>
        }
      >
        Take 15–20 sharp photos on the same camera and zoom. Tilt the board and move it into the corners of the frame,
        where distortion is strongest.
      </SectionHeading>

      <ImportAlert
        importError={importState.importError}
        rejects={importState.rejects}
        onDismiss={importState.dismissMessages}
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,23.5rem)]">
        <div className="min-w-0 space-y-4">
          <CaptureStagePanel
            reviewImage={stage.reviewImage}
            spec={spec}
            snapshot={snapshot}
            engineReady={engineReady}
            importing={importState.importing}
            activeDeviceLabel={activeDeviceLabel}
            videoRef={videoRef}
            fileInputRef={fileInputRef}
            videoAspect={stage.videoAspect}
            live={live}
            autoCapture={capture.autoCapture}
            capturing={capture.capturing}
            onSwitchCamera={onSwitchCamera}
            onReconnect={onReconnect}
            onFileInput={handleFileInput}
            onChoosePhotos={onChoosePhotos}
            onVideoDimensions={stage.updateVideoAspect}
            onConnect={connect}
            onCapture={() => void capture.captureLive()}
            onAutoCaptureChange={capture.setAutoCapture}
            onClearReview={stage.clearReview}
            onRemoveReview={onRemoveReview}
          />

          <CapturedViewsPanel
            images={workspace.images}
            spec={spec}
            importing={importState.importing}
            targetReached={progress.targetReached}
            demoLoading={importState.demoLoading}
            engineReady={engineReady}
            reviewImageId={stage.reviewImage?.id ?? null}
            onLoadDemo={() => void importState.loadDemo()}
            onOpenReview={stage.openReview}
            onRemoveImage={onRemoveImage}
            onClearAll={() => setConfirmClear(true)}
          />
        </div>

        <div className="space-y-5">
          <TargetInUsePanel
            targetName={workspace.targetName}
            summary={summary}
            onOpenTarget={onOpenTarget}
          />

          <ShotChecksPanel
            checks={progress.checks}
            imageCount={workspace.images.length}
            engineVariant={engineVariant}
          />

          <CoveragePanel coverage={progress.coverage} coveredCells={progress.coveredCells} />
        </div>
      </div>

      {dragActive && <DropOverlay />}

      <ConfirmDialog
        open={confirmClear}
        title="Remove all captured photos?"
        description="This clears the captured views and the current solve. Saved calibrations in your library are kept."
        confirmLabel="Clear all photos"
        onClose={() => setConfirmClear(false)}
        onConfirm={() => {
          stage.clearReview();
          importState.clearRejects();
          dispatch({ type: 'clearImages' });
        }}
      />
    </div>
  );
}
