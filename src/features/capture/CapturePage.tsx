import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CameraOff,
  Check,
  ImagePlus,
  Info,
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
import { captureStillFromVideo } from '@/lib/camera/CameraController';
import { fileToCandidate, importCalibrationImage, type ImportCandidate } from '@/lib/capturePipeline';
import type { RejectedImport } from '@/domain/capture';
import {
  innerCornerCount,
  isCharuco,
  isCheckerboard,
  targetDetectionKey,
  targetLabel,
  targetSummary,
  type TargetSpec,
} from '@/domain/target';
import {
  CornerOverlay,
  CoverageGrid,
  QualityNotes,
  ReviewStage,
  Thumbnail,
} from './CaptureParts';
import { useCamera } from './useCamera';
import { coverageCounts, meanCornerDistance, summarizePoses } from './pose';

interface LiveDetection {
  found: boolean;
  corners: number[];
  count: number;
  width: number;
  height: number;
}

const MAX_LIVE_EDGE = 800;

function liveFrameSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAX_LIVE_EDGE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function CapturePage() {
  const { workspace, dispatch } = useWorkspace();
  const engine = useVisionEngine();
  const { controller, snapshot, connect, switchTo } = useCamera();
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [videoAspect, setVideoAspect] = useState(16 / 9);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [live, setLive] = useState<LiveDetection | null>(null);
  const [autoCapture, setAutoCapture] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [rejects, setRejects] = useState<RejectedImport[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const capturingRef = useRef(false);
  const lastAutoRef = useRef(0);
  const prevDetectionRef = useRef<LiveDetection | null>(null);
  const captureLiveRef = useRef<() => Promise<void>>(async () => {});

  const spec: TargetSpec = workspace.targetSpec;
  const boardOnly = isCheckerboard(spec);
  const summary = targetSummary(spec);
  const totalCorners = innerCornerCount(spec);
  const reviewImage = reviewId ? (workspace.images.find((image) => image.id === reviewId) ?? null) : null;
  const viewingLive = !reviewImage;
  const targetReached = workspace.images.length >= 15;
  const averageCorners = workspace.images.length
    ? workspace.images.reduce((sum, image) => sum + image.detection.cornerCount, 0) / workspace.images.length
    : 0;

  const coverage = useMemo(() => coverageCounts(workspace.images), [workspace.images]);
  const coveredCells = coverage.filter((cell) => cell.count > 0).length;
  const poses = useMemo(() => summarizePoses(workspace.images, spec), [workspace.images, spec]);

  const addCandidates = useCallback(
    async (candidates: ImportCandidate[]) => {
      if (candidates.length === 0) return;
      if (engine.state.status !== 'ready') {
        setImportError('The OpenCV engine is still starting. Wait a moment and try again.');
        return;
      }
      setImporting(true);
      setImportError(null);
      setRejects([]);
      let frame = workspace.workingFrame;
      const accepted = [];
      const rejected: RejectedImport[] = [];
      try {
        for (const candidate of candidates) {
          try {
            const outcome = await importCalibrationImage(candidate, workspace.targetSpec, frame, engine.client);
            if (outcome.ok) {
              accepted.push(outcome.image);
              frame = outcome.workingFrame;
            } else {
              rejected.push({ name: candidate.name, reason: outcome.reason });
            }
          } catch (error) {
            rejected.push({
              name: candidate.name,
              reason: error instanceof Error ? error.message : 'This image could not be processed.',
            });
          }
        }
      } finally {
        setImporting(false);
      }
      if (accepted.length > 0 && frame) {
        dispatch({ type: 'addImages', images: accepted, frame, mode: 'append' });
      }
      setRejects(rejected);
    },
    [dispatch, engine.client, engine.state.status, workspace.targetSpec, workspace.workingFrame],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      const images = files.filter((file) => file.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp|gif|avif)$/i.test(file.name));
      if (images.length === 0) {
        setImportError('Choose image files such as JPEG, PNG or WebP.');
        return;
      }
      await addCandidates(images.map(fileToCandidate));
    },
    [addCandidates],
  );

  const loadDemo = useCallback(async () => {
    setDemoLoading(true);
    setImportError(null);
    setRejects([]);
    try {
      const manifestUrl = new URL(spec.kind === 'charuco' ? 'demo-charuco/manifest.json' : 'demo/manifest.json', document.baseURI);
      const manifestResponse = await fetch(manifestUrl);
      if (!manifestResponse.ok) throw new Error(`Demo manifest could not be loaded (${manifestResponse.status}).`);
      const manifest = (await manifestResponse.json()) as {
        target: TargetSpec;
        images: Array<{ file: string; name: string }>;
      };
      if (manifest.target && targetDetectionKey(manifest.target) !== targetDetectionKey(spec)) {
        setImportError(
          `The demo set uses ${targetLabel(manifest.target)}. Apply that target geometry on the Target step first, or simply upload your own photos.`,
        );
        return;
      }
      const candidates: ImportCandidate[] = [];
      for (const entry of manifest.images) {
        const blob = await fetch(new URL(entry.file, manifestUrl)).then((response) => {
          if (!response.ok) throw new Error(`Demo photo ${entry.file} could not be loaded.`);
          return response.blob();
        });
        candidates.push({ blob, name: entry.name, source: 'demo', mimeType: 'image/jpeg' });
      }
      setReviewId(null);
      await addCandidates(candidates);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'The demo photos could not be loaded.');
    } finally {
      setDemoLoading(false);
    }
  }, [addCandidates, spec]);

  const captureLive = useCallback(async () => {
    if (capturingRef.current) return;
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !viewingLive) return;
    capturingRef.current = true;
    setCapturing(true);
    setImportError(null);
    try {
      const blob = await captureStillFromVideo(video, controller.getStream());
      const active = snapshot.devices.find((device) => device.deviceId === snapshot.activeDeviceId);
      await addCandidates([
        {
          blob,
          name: `Capture ${String(workspace.images.length + 1).padStart(2, '0')}`,
          source: 'camera',
          camera: {
            deviceId: snapshot.activeDeviceId ?? 'default',
            label: active?.label ?? 'Camera',
            width: 0,
            height: 0,
          },
        },
      ]);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'The photo could not be captured.');
    } finally {
      capturingRef.current = false;
      setCapturing(false);
    }
  }, [addCandidates, controller, snapshot.activeDeviceId, snapshot.devices, viewingLive, workspace.images.length]);

  useEffect(() => {
    captureLiveRef.current = captureLive;
  }, [captureLive]);

  // Attach the active stream to the preview video. Re-runs when returning
  // from a reviewed photo because the video element remounts.
  useEffect(() => {
    const video = videoRef.current;
    const stream = controller.getStream();
    if (!video || !stream || snapshot.status !== 'connected' || !viewingLive) return;
    if (video.srcObject !== stream) video.srcObject = stream;
    void video.play().catch(() => {});
  }, [controller, snapshot.status, snapshot.activeDeviceId, viewingLive]);

  // Live checkerboard detection, throttled and capped at one in-flight frame.
  useEffect(() => {
    if (snapshot.status !== 'connected' || !viewingLive || engine.state.status !== 'ready') {
      setLive(null);
      return;
    }
    let cancelled = false;
    let timer: number | undefined;
    let inFlight = false;

    const tick = async () => {
      if (cancelled || inFlight) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        timer = window.setTimeout(() => void tick(), 260);
        return;
      }
      inFlight = true;
      try {
        const frame = liveFrameSize(video.videoWidth, video.videoHeight);
        const bitmap = await createImageBitmap(video, {
          resizeWidth: frame.width,
          resizeHeight: frame.height,
          resizeQuality: 'low',
        });
        const result = await engine.client.detectBoard(bitmap, {
          target: spec,
          analyze: false,
        });
        if (!cancelled) {
          setLive({
            found: result.found,
            corners: Array.from(result.corners),
            count: result.ids?.length ?? result.corners.length / 2,
            width: frame.width,
            height: frame.height,
          });
        }
      } catch {
        // A transient frame/decode error should never stop the preview loop.
      } finally {
        inFlight = false;
        if (!cancelled) timer = window.setTimeout(() => void tick(), 220);
      }
    };

    timer = window.setTimeout(() => void tick(), 140);
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      setLive(null);
    };
  }, [engine.client, engine.state.status, snapshot.status, snapshot.activeDeviceId, spec, viewingLive]);

  // Hands-free capture: two consecutive detections must be stable, the pose
  // must differ from everything already captured, and a cooldown must pass.
  useEffect(() => {
    if (!autoCapture) {
      prevDetectionRef.current = null;
      return;
    }
    if (!live?.found || snapshot.status !== 'connected' || !viewingLive || importing || capturing) return;
    const previous = prevDetectionRef.current;
    prevDetectionRef.current = live;
    if (!previous?.found) return;
    if (previous.width !== live.width || previous.height !== live.height) return;
    if (previous.count !== live.count) return;

    const movement = meanCornerDistance(
      previous.corners,
      { width: previous.width, height: previous.height },
      live.corners,
      { width: live.width, height: live.height },
    );
    if (movement > 3) return;
    if (Date.now() - lastAutoRef.current < 3200) return;

    const novel = workspace.images.every(
      (image) =>
        meanCornerDistance(
          image.detection.corners,
          { width: image.workingWidth, height: image.workingHeight },
          live.corners,
          { width: live.width, height: live.height },
        ) >
        live.width * 0.045,
    );
    if (!novel) return;

    lastAutoRef.current = Date.now();
    prevDetectionRef.current = null;
    void captureLiveRef.current();
  }, [autoCapture, capturing, importing, live, snapshot.status, viewingLive, workspace.images]);

  // Global Space shortcut for the shutter while the Capture step is live.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)) return;
      if (snapshot.status !== 'connected' || !viewingLive || engine.state.status !== 'ready') return;
      event.preventDefault();
      void captureLiveRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [engine.state.status, snapshot.status, viewingLive]);

  const handleFileInput = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setReviewId(null);
    void addFiles(Array.from(files));
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length > 0) {
      setReviewId(null);
      void addFiles(files);
    }
  };

  const activeDeviceLabel =
    snapshot.devices.find((device) => device.deviceId === snapshot.activeDeviceId)?.label ?? 'Camera';

  const cameraError = snapshot.error;

  const checks = isCharuco(spec)
    ? [
        { label: 'At least 8 usable views', ok: workspace.images.length >= 8, detail: `${workspace.images.length} captured · 15+ recommended` },
        { label: 'Board seen across the frame', ok: coveredCells >= 6, detail: `${coveredCells} of 9 regions used` },
        { label: 'Views rotated in-plane', ok: poses.rotated > 0, detail: 'Vary the angle of the board between shots' },
        { label: 'Close and distant views', ok: poses.closeUp > 0 && poses.distant > 0, detail: `${poses.closeUp} close · ${poses.distant} far` },
        {
          label: 'Corners detected on most views',
          ok: averageCorners >= Math.max(8, totalCorners * 0.5),
          detail: `Average ${averageCorners.toFixed(0)} of up to ${totalCorners} ChArUco corners`,
        },
      ]
    : [
        { label: 'At least 8 usable views', ok: workspace.images.length >= 8, detail: `${workspace.images.length} captured · 15+ recommended` },
        { label: 'Board seen across the frame', ok: coveredCells >= 7, detail: `${coveredCells} of 9 regions used` },
        { label: 'Tilted toward the camera', ok: poses.tiltedUp + poses.tiltedDown > 0, detail: 'Tilt up and down as well as left/right' },
        { label: 'Views rotated in-plane', ok: poses.rotated > 0, detail: 'Rotate the sheet a little between shots' },
        { label: 'Close and distant views', ok: poses.closeUp > 0 && poses.distant > 0, detail: `${poses.closeUp} close · ${poses.distant} far` },
      ];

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
        eyebrow="Step 2 · Capture"
        title="Show the calibration board to the camera in every direction."
        actions={
          <Button
            variant="primary"
            iconAfter={<ArrowRight className="size-4" aria-hidden />}
            onClick={() => dispatch({ type: 'setStep', step: 'calibrate' })}
            disabled={workspace.images.length < 4}
          >
            {workspace.images.length < 4 ? `Add ${4 - workspace.images.length} more to solve` : 'Continue to calibration'}
          </Button>
        }
      >
        Take 15–20 sharp photos. Tilt the board in different directions, rotate it and move it into the corners of the
        frame — the distortion is strongest there. Stay on the same camera and orientation for every photo.
      </SectionHeading>

      {(importError || rejects.length > 0) && (
        <Alert
          tone={importError ? 'danger' : 'warning'}
          icon={<AlertTriangle className="size-4" />}
          title={importError ?? `${rejects.length} image${rejects.length === 1 ? '' : 's'} were not added`}
          action={
            <Button variant="ghost" size="sm" onClick={() => { setImportError(null); setRejects([]); }} aria-label="Dismiss import messages">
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
                  <span className="font-medium text-mist-100">{reject.name}:</span> {reject.reason}
                </li>
              ))}
              {rejects.length > 4 && <li>…and {rejects.length - 4} more.</li>}
            </ul>
          )}
        </Alert>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,23.5rem)]">
        <div className="min-w-0 space-y-4">
          <Panel padded={false} className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-signal-300/15 px-4 py-3">
              <span className="flex items-center gap-2 text-sm font-semibold text-mist-100">
                {viewingLive ? <Video className="size-4 text-signal-300" aria-hidden /> : <ScanLine className="size-4 text-signal-300" aria-hidden />}
                {viewingLive ? 'Live camera' : 'Photo review'}
              </span>
              {snapshot.status === 'connected' && viewingLive && (
                <span className="hidden items-center gap-2 rounded-[3px] border border-signal-300/20 bg-ink-950/40 px-2.5 py-1 font-mono text-[0.62rem] uppercase tracking-[0.08em] text-mist-400 sm:inline-flex">
                  <StatusDot tone="signal" pulse /> {activeDeviceLabel}
                </span>
              )}
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {snapshot.devices.length > 1 && snapshot.status === 'connected' && (
                  <SelectField
                    aria-label="Choose camera"
                    value={snapshot.activeDeviceId ?? ''}
                    onValueChange={(deviceId) => {
                      setReviewId(null);
                      switchTo(deviceId);
                    }}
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
                    onClick={() => {
                      setReviewId(null);
                      connect();
                    }}
                    title="Reconnect the camera"
                  >
                    Reconnect
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<ImagePlus className="size-3.5" aria-hidden />}
                  onClick={() => fileInputRef.current?.click()}
                  loading={importing}
                  disabled={engine.state.status !== 'ready'}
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
                    handleFileInput(event.target.files);
                    event.target.value = '';
                  }}
                />
              </div>
            </div>

            <div className="relative flex min-h-[22rem] items-center justify-center blueprint-well sm:min-h-[30rem]">
              {reviewImage ? (
                <ReviewStage image={reviewImage} target={spec} />
              ) : snapshot.status === 'connected' ? (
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
                        if (video.videoWidth && video.videoHeight) setVideoAspect(video.videoWidth / video.videoHeight);
                      }}
                    />
                    {live?.found && (
                      <CornerOverlay
                        corners={live.corners}
                        width={live.width}
                        height={live.height}
                        grid={boardOnly ? { cols: spec.innerCols, rows: spec.innerRows } : undefined}
                      />
                    )}
                    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
                      <span
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md ${
                          live?.found
                            ? 'border-signal-400/35 bg-ink-950/75 text-signal-300'
                            : 'border-signal-300/20 bg-ink-950/70 text-mist-300'
                        }`}
                      >
                        {live?.found ? <Check className="size-3.5" aria-hidden /> : <ScanLine className="size-3.5" aria-hidden />}
                        {live?.found
                          ? `Board found · ${live.count} corner${live.count === 1 ? '' : 's'}`
                          : boardOnly
                            ? 'Looking for the checkerboard…'
                            : 'Looking for ChArUco markers…'}
                      </span>
                      {autoCapture && (
                        <span className="inline-flex items-center gap-2 rounded-[3px] border border-amber-glow/35 bg-ink-950/75 px-3 py-1.5 font-mono text-[0.64rem] font-medium uppercase tracking-[0.08em] text-amber-glow backdrop-blur-md">
                          <span className="size-1.5 animate-pulse rounded-full bg-amber-glow" /> Hands-free on
                        </span>
                      )}
                    </div>
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-3">
                      <span className="rounded-[3px] border border-signal-300/15 bg-ink-950/70 px-3 py-1 font-mono text-[0.62rem] tracking-[0.02em] text-mist-300 backdrop-blur-md">
                        {autoCapture ? 'Hold the board steady to capture automatically' : 'Tilt the board and move it into the frame corners'}
                      </span>
                    </div>
                  </div>
                </div>
              ) : snapshot.status === 'requesting' ? (
                <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
                  <span className="grid size-12 place-items-center rounded-lg bg-signal-950/70 text-signal-300">
                    <Spinner className="size-5" />
                  </span>
                  <div>
                    <p className="font-semibold text-mist-100">Waiting for camera permission…</p>
                    <p className="mt-1 max-w-sm text-sm leading-6 text-mist-400">
                      Allow camera access in the browser prompt. You can also add photos from disk at any time.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex max-w-md flex-col items-center gap-3 px-6 py-14 text-center">
                  <span className="grid size-12 place-items-center rounded-lg bg-white/[0.05] text-signal-300">
                    <CameraOff className="size-5" aria-hidden />
                  </span>
                  <div>
                    <p className="font-semibold text-mist-100">{cameraError ? cameraError.message : 'Bring your own camera'}</p>
                    <p className="mt-1.5 text-sm leading-6 text-mist-400">
                      {cameraError
                        ? cameraError.hint
                        : 'Connect a webcam, or add photos you have already taken with your phone or camera.'}
                    </p>
                  </div>
                  <div className="mt-1 flex flex-wrap justify-center gap-2">
                    <Button variant="primary" icon={<Camera className="size-4" aria-hidden />} onClick={connect}>
                      {cameraError ? 'Try camera again' : 'Enable camera'}
                    </Button>
                    <Button variant="secondary" icon={<ImagePlus className="size-4" aria-hidden />} onClick={() => fileInputRef.current?.click()}>
                      Add photos
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-signal-300/15 px-4 py-3">
              {reviewImage ? (
                <>
                  <Button variant="primary" icon={<Video className="size-4" aria-hidden />} onClick={() => setReviewId(null)}>
                    Back to live camera
                  </Button>
                  <Button
                    variant="danger"
                    icon={<Trash2 className="size-4" aria-hidden />}
                    onClick={() => {
                      dispatch({ type: 'removeImage', imageId: reviewImage.id });
                      setReviewId(null);
                    }}
                  >
                    Remove photo
                  </Button>
                  <div className="ml-auto text-right">
                    <QualityNotes image={reviewImage} />
                    <span className="mt-1 block truncate text-xs text-mist-500">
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
                    onClick={() => void captureLive()}
                    loading={capturing}
                    disabled={snapshot.status !== 'connected' || engine.state.status !== 'ready' || importing}
                    className="min-w-36"
                  >
                    Capture photo
                    <Kbd>Space</Kbd>
                  </Button>
                  <Checkbox
                    label="Hands-free capture"
                    checked={autoCapture}
                    onChange={setAutoCapture}
                    disabled={snapshot.status !== 'connected'}
                    hint="Steady board + new position"
                  />
                  <span className="ml-auto text-xs text-mist-500">
                    {snapshot.status === 'connected' ? 'Still photos at the camera’s highest available resolution' : 'Camera not connected'}
                  </span>
                </>
              )}
            </div>
          </Panel>

          <Panel className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <p className="eyebrow">Captured views</p>
                <Badge tone={targetReached ? 'signal' : workspace.images.length >= 8 ? 'amber' : 'muted'}>
                  {workspace.images.length} / 15 target
                </Badge>
                {importing && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-mist-400">
                    <Spinner className="size-3.5" /> Detecting corners…
                  </span>
                )}
              </div>
              {workspace.images.length > 0 && (
                <Button variant="ghost" size="sm" icon={<Trash2 className="size-3.5" aria-hidden />} onClick={() => setConfirmClear(true)}>
                  Clear all
                </Button>
              )}
            </div>
            {workspace.images.length === 0 ? (
              <div className="rounded-lg border border-dashed border-signal-300/25 bg-ink-950/30 px-4 py-7 text-center">
                <p className="text-sm font-medium text-mist-200">No photos yet</p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-mist-500">
                  {boardOnly
                    ? `Capture with the camera or add existing photos. Every photo is checked for the full ${spec.innerCols} × ${spec.innerRows} inner-corner grid before it is accepted.`
                    : 'Capture with the camera or add existing photos. Photos need at least 6 detected ChArUco corners — part of the board may be hidden behind the frame edge.'}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Sparkles className="size-3.5" aria-hidden />}
                    loading={demoLoading}
                    disabled={importing || engine.state.status !== 'ready'}
                    onClick={() => void loadDemo()}
                  >
                    {boardOnly ? 'Load 18 demo photos' : 'Load ChArUco demo photos'}
                  </Button>
                  <span className="text-[0.68rem] text-mist-500">
                    {boardOnly
                      ? 'Synthetic wide-angle set with known ground truth · 8 × 5, 20 mm'
                      : 'Synthetic wide-angle ChArUco set · AprilTag 36h11 · known ground truth'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="scrollbar-thin -mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
                {workspace.images.map((image, index) => (
                  <Thumbnail
                    key={image.id}
                    image={image}
                    index={index}
                    active={reviewImage?.id === image.id}
                    onSelect={() => setReviewId(image.id)}
                    onRemove={() => {
                      dispatch({ type: 'removeImage', imageId: image.id });
                      if (reviewImage?.id === image.id) setReviewId(null);
                    }}
                  />
                ))}
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel className="space-y-3" data-testid="capture-target">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="eyebrow">Target in use</p>
                <p className="mt-1 truncate font-semibold text-mist-100">{workspace.targetName || 'Checkerboard'}</p>
                <p className="num mt-1 text-xs text-mist-400">
                  {summary.primary} · {summary.secondary}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => dispatch({ type: 'setStep', step: 'target' })}>
                Change
              </Button>
            </div>
            <p className="text-xs leading-5 text-mist-500">
              {boardOnly
                ? 'Detection checks every photo for this inner-corner grid; calibration uses the square size for millimetre poses. Changing the grid clears the captured photos.'
                : 'Detection looks for AprilTag 36h11 markers and interpolates the ChArUco corners between them; calibration uses the square size for millimetre poses. Changing the board geometry clears the captured photos.'}
            </p>
          </Panel>

          <Panel className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow">Shot progress</p>
                <p className="mt-1 flex items-baseline gap-1.5">
                  <span className="num text-3xl font-semibold tracking-[-0.04em] text-mist-100">{workspace.images.length}</span>
                  <span className="text-sm text-mist-400">of 15 recommended</span>
                </p>
              </div>
              {engine.state.status === 'ready' && engine.state.info && (
                <Badge tone="signal">{engine.state.info.variant === 'threaded' ? 'Multi-thread' : 'Single-thread'}</Badge>
              )}
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-ink-700">
              <div
                className="h-full rounded-full bg-gradient-to-r from-signal-500 to-signal-300 transition-[width] duration-500"
                style={{ width: `${Math.min(100, (workspace.images.length / 15) * 100)}%` }}
              />
            </div>
            <ul className="space-y-2">
              {checks.map((check) => (
                <li key={check.label} className="flex items-start gap-2.5 text-sm">
                  <span
                    className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-[2px] border ${
                      check.ok ? 'border-signal-400/40 bg-signal-950/70 text-signal-300' : 'border-signal-300/25 text-transparent'
                    }`}
                  >
                    <Check className="size-2.5" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className={check.ok ? 'text-mist-200' : 'text-mist-300'}>{check.label}</span>
                    <span className="mt-0.5 block text-xs text-mist-500">{check.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="space-y-4">
            <div>
              <p className="eyebrow">Frame coverage</p>
              <p className="mt-1 text-sm text-mist-400">Where the board’s centre landed in each photo.</p>
            </div>
            <div className="flex items-center gap-4">
              <CoverageGrid cells={coverage} />
              <div className="space-y-1.5 text-sm text-mist-300">
                <p className="font-medium text-mist-100">
                  {coveredCells} <span className="font-normal text-mist-400">of 9 regions</span>
                </p>
                <p className="text-xs leading-5 text-mist-500">
                  Aim for the outer eight cells, not just the middle. Distortion grows toward the edges.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 border-t border-signal-300/15 pt-3 text-[0.68rem]">
              {(boardOnly
                ? [
                    { label: `Left tilt ${poses.tiltedLeft}`, ok: poses.tiltedLeft > 0 },
                    { label: `Right tilt ${poses.tiltedRight}`, ok: poses.tiltedRight > 0 },
                    { label: `Up tilt ${poses.tiltedUp}`, ok: poses.tiltedUp > 0 },
                    { label: `Down tilt ${poses.tiltedDown}`, ok: poses.tiltedDown > 0 },
                    { label: `Rotated ${poses.rotated}`, ok: poses.rotated > 0 },
                  ]
                : [
                    { label: `Rotated ${poses.rotated}`, ok: poses.rotated > 0 },
                    { label: `Close ${poses.closeUp}`, ok: poses.closeUp > 0 },
                    { label: `Far ${poses.distant}`, ok: poses.distant > 0 },
                    { label: `Avg corners ${averageCorners.toFixed(0)}/${totalCorners}`, ok: averageCorners >= Math.max(8, totalCorners * 0.5) },
                  ]
              ).map((chip) => (
                <span
                  key={chip.label}
                  className={`rounded-[3px] border px-2 py-1 font-mono text-[0.62rem] uppercase tracking-[0.06em] ${
                    chip.ok ? 'border-signal-400/25 bg-signal-950/45 text-signal-300' : 'border-white/8 bg-black/20 text-mist-500'
                  }`}
                >
                  {chip.label}
                </span>
              ))}
            </div>
          </Panel>

          <Panel className="space-y-3 text-sm leading-6 text-mist-400">
            <div className="flex items-center gap-2">
              <Info className="size-4 text-signal-300" aria-hidden />
              <h3 className="font-semibold text-mist-100">Getting clean {boardOnly ? 'corners' : 'detections'}</h3>
            </div>
            <ul className="list-disc space-y-1.5 pl-4 marker:text-mist-600">
              {boardOnly ? (
                <>
                  <li>Keep the whole checkerboard in view and avoid glare on glossy sheets.</li>
                  <li>Tilt it forward, back, left and right by roughly 20–45°.</li>
                </>
              ) : (
                <>
                  <li>The whole board no longer needs to fit: partial views still give usable ChArUco corners.</li>
                  <li>Keep AprilTag markers sharp and well lit; motion blur or glare breaks marker decoding.</li>
                </>
              )}
              <li>Don’t change zoom, focus mode, camera or orientation mid-set.</li>
              <li>Phone cameras may pre-correct distortion; use the raw or pro mode if available.</li>
            </ul>
          </Panel>
        </div>
      </div>

      {dragActive && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-ink-950/80 p-8 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2 rounded-lg border-2 border-dashed border-signal-400/60 bg-ink-850/90 px-10 py-8 text-center">
            <ImagePlus className="size-7 text-signal-300" aria-hidden />
            <p className="text-lg font-semibold">Drop photos to add them</p>
            <p className="text-sm text-mist-400">The same camera and orientation for every photo, please.</p>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="Remove all captured photos?"
        description="This clears the captured views and the current solve. Saved calibrations in your library are kept."
        confirmLabel="Clear all photos"
        onClose={() => setConfirmClear(false)}
        onConfirm={() => {
          setReviewId(null);
          setRejects([]);
          dispatch({ type: 'clearImages' });
        }}
      />
    </div>
  );
}
