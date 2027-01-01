import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import type { CapturedImage, RejectedImport } from '@/features/capture/capture';
import type { TargetSpec } from '@/features/targets/target';
import { innerCornerCount, isCharuco } from '@/features/targets/target';
import type { PersistedWorkspace, WorkspaceAction } from '@/features/workspace';
import { captureStillFromVideo, type CameraController, type CameraSnapshot } from '@/lib/camera/CameraController';
import {
  fileToCandidate,
  importCalibrationImage,
  type ImportCandidate,
} from '@/lib/capturePipeline';
import { errorMessage } from '@/lib/errors';
import { fitLongEdge } from '@/lib/images';
import type { UseVisionEngineResult } from '@/lib/opencv/useVisionEngine';
import { coverageCounts, meanCornerDistance, summarizePoses, type CoverageCell } from './pose';

export interface LiveDetection {
  found: boolean;
  corners: number[];
  count: number;
  width: number;
  height: number;
}

const MAX_LIVE_EDGE = 800;

export function useCaptureStage(images: CapturedImage[]) {
  const [videoAspect, setVideoAspect] = useState(16 / 9);
  const [reviewId, setReviewId] = useState<string | null>(null);

  const reviewImage = reviewId ? (images.find((image) => image.id === reviewId) ?? null) : null;
  const viewingLive = !reviewImage;

  const openReview = useCallback((imageId: string) => setReviewId(imageId), []);
  const clearReview = useCallback(() => setReviewId(null), []);
  const updateVideoAspect = useCallback((width: number, height: number) => {
    if (width && height) setVideoAspect(width / height);
  }, []);

  return {
    videoAspect,
    reviewId,
    reviewImage,
    viewingLive,
    openReview,
    clearReview,
    updateVideoAspect,
  };
}

export function useCaptureImport({
  workspace,
  dispatch,
  engine,
  clearReview,
  openReview,
}: {
  workspace: PersistedWorkspace;
  dispatch: (action: WorkspaceAction) => void;
  engine: UseVisionEngineResult;
  clearReview: () => void;
  openReview: (id: string) => void;
}) {
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState('');
  const busy = useRef(false);
  const demoBusy = useRef(false);
  const batch = useRef(0);
  useEffect(() => () => { batch.current += 1; }, [workspace.targetSpec, workspace.images]);
  const [rejects, setRejects] = useState<RejectedImport[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const spec = workspace.targetSpec;

  const addCandidates = useCallback(
    async (candidates: ImportCandidate[], demoTarget?: TargetSpec) => {
      if (!candidates.length || busy.current || (demoBusy.current && !demoTarget)) return;
      if (engine.state.status !== 'ready') {
        setImportError('The OpenCV engine is still starting. Wait a moment and try again.');
        return;
      }
      const current = batch.current;
      busy.current = true;
      setImporting(true);
      setImportError(null);
      setRejects([]);
      let frame = workspace.workingFrame;
      const accepted: CapturedImage[] = [];
      const rejected: RejectedImport[] = [];
      try {
        for (const [index, candidate] of candidates.entries()) {
          if (batch.current !== current) return;
          setProgress(`Checking photo ${index + 1} of ${candidates.length}…`);
          try {
            const outcome = await importCalibrationImage(candidate, demoTarget ?? workspace.targetSpec, frame, engine.client);
            if (outcome.ok) {
              accepted.push(outcome.image);
              frame = outcome.workingFrame;
            } else {
              rejected.push({ name: candidate.name, reason: outcome.reason });
            }
          } catch (error) {
            rejected.push({
              name: candidate.name,
              reason: errorMessage(error, 'This image could not be processed.'),
            });
          }
        }
      } finally {
        busy.current = false;
        setProgress('');
        setImporting(false);
      }
      if (batch.current !== current) return;
      if (accepted.length > 0 && frame) {
        if (demoTarget) dispatch({ type: 'setTarget', spec: demoTarget, name: isCharuco(demoTarget) ? 'My ChArUco board' : 'My checkerboard' });
        dispatch({ type: 'addImages', images: accepted, frame, mode: 'append' });
        if (accepted[0]?.source !== 'camera') openReview(accepted[0]!.id);
      }
      setRejects(rejected);
    },
    [dispatch, engine.client, engine.state.status, workspace.targetSpec, workspace.workingFrame, openReview],
  );

  const addFiles = useCallback(
    async (files: File[]) => {
      const images = files.filter(
        (file) => file.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp|gif|avif)$/i.test(file.name),
      );
      if (images.length === 0) {
        setImportError('Choose image files such as JPEG, PNG or WebP.');
        return;
      }
      await addCandidates(images.map(fileToCandidate));
    },
    [addCandidates],
  );

  const loadDemo = useCallback(async () => {
    if (busy.current || demoBusy.current || workspace.images.length) return;
    const current = batch.current;
    demoBusy.current = true;
    setDemoLoading(true);
    setImportError(null);
    setRejects([]);
    try {
      const manifestUrl = new URL(
        spec.kind === 'charuco' ? 'demo-charuco/manifest.json' : 'demo/manifest.json',
        document.baseURI,
      );
      const manifestResponse = await fetch(manifestUrl);
      if (!manifestResponse.ok) {
        throw new Error(`Demo manifest could not be loaded (${manifestResponse.status}).`);
      }
      const manifest = (await manifestResponse.json()) as {
        target: TargetSpec;
        images: Array<{ file: string; name: string }>;
      };
      const candidates: ImportCandidate[] = [];
      for (const entry of manifest.images) {
        if (batch.current !== current) return;
        const blob = await fetch(new URL(entry.file, manifestUrl)).then((response) => {
          if (!response.ok) throw new Error(`Demo photo ${entry.file} could not be loaded.`);
          return response.blob();
        });
        candidates.push({ blob, name: entry.name, source: 'demo', mimeType: 'image/jpeg' });
      }
      if (batch.current !== current) return;
      clearReview();
      await addCandidates(candidates, manifest.target);
    } catch (error) {
      setImportError(errorMessage(error, 'The demo photos could not be loaded.'));
    } finally {
      demoBusy.current = false;
      setDemoLoading(false);
    }
  }, [addCandidates, clearReview, spec, workspace.images.length]);

  const dismissMessages = useCallback(() => {
    setImportError(null);
    setRejects([]);
  }, []);

  const clearRejects = useCallback(() => setRejects([]), []);

  return {
    importing: importing || demoLoading,
    progress: progress || (demoLoading ? 'Loading sample photos…' : ''),
    cancel: () => { batch.current += 1; },
    rejects,
    importError,
    demoLoading,
    addCandidates,
    addFiles,
    loadDemo,
    setImportError,
    dismissMessages,
    clearRejects,
  };
}

export function useLiveDetection({
  snapshot,
  viewingLive,
  engine,
  spec,
  videoRef,
}: {
  snapshot: CameraSnapshot;
  viewingLive: boolean;
  engine: UseVisionEngineResult;
  spec: TargetSpec;
  videoRef: RefObject<HTMLVideoElement | null>;
}) {
  const [live, setLive] = useState<LiveDetection | null>(null);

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
        const frame = fitLongEdge(video.videoWidth, video.videoHeight, MAX_LIVE_EDGE);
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
  }, [engine.client, engine.state.status, snapshot.activeDeviceId, snapshot.status, spec, videoRef, viewingLive]);

  return live;
}

export function useLiveCapture({
  controller,
  snapshot,
  videoRef,
  viewingLive,
  images,
  engine,
  importing,
  live,
  addCandidates,
  setImportError,
}: {
  controller: CameraController;
  snapshot: CameraSnapshot;
  videoRef: RefObject<HTMLVideoElement | null>;
  viewingLive: boolean;
  images: CapturedImage[];
  engine: UseVisionEngineResult;
  importing: boolean;
  live: LiveDetection | null;
  addCandidates: (candidates: ImportCandidate[]) => Promise<void>;
  setImportError: (message: string | null) => void;
}) {
  const [autoCapture, setAutoCapture] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const capturingRef = useRef(false);
  const lastAutoRef = useRef(0);
  const prevDetectionRef = useRef<LiveDetection | null>(null);
  const captureLiveRef = useRef<() => Promise<void>>(async () => {});

  const captureLive = useCallback(async () => {
    if (capturingRef.current) return;
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !viewingLive) return;
    capturingRef.current = true;
    setCapturing(true);
    setImportError(null);
    try {
      const blob = await captureStillFromVideo(video, controller.getStream(), snapshot.profile?.resolution);
      const active = snapshot.devices.find((device) => device.deviceId === snapshot.activeDeviceId);
      await addCandidates([
        {
          blob,
          name: `Capture ${String(images.length + 1).padStart(2, '0')}`,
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
      setImportError(errorMessage(error, 'The photo could not be captured.'));
    } finally {
      capturingRef.current = false;
      setCapturing(false);
    }
  }, [
    addCandidates,
    controller,
    images.length,
    setImportError,
    snapshot.activeDeviceId,
    snapshot.devices,
    snapshot.profile,
    videoRef,
    viewingLive,
  ]);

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
  }, [controller, snapshot.activeDeviceId, snapshot.status, videoRef, viewingLive]);

  // Hands-free capture: two consecutive detections must be stable, the pose
  // must differ from everything already captured, and a cooldown must pass.
  useEffect(() => {
    if (!autoCapture) {
      prevDetectionRef.current = null;
      return;
    }
    if (!live?.found || snapshot.status !== 'connected' || !viewingLive || importing || capturing || document.querySelector('dialog[open]')) return;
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

    const novel = images.every(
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
  }, [autoCapture, capturing, images, importing, live, snapshot.status, viewingLive]);

  // Global Space shortcut for the shutter while the Capture step is live.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat || event.defaultPrevented || importing || capturing || document.querySelector('dialog[open]')) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)) return;
      if (snapshot.status !== 'connected' || !viewingLive || engine.state.status !== 'ready') return;
      event.preventDefault();
      void captureLiveRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [engine.state.status, snapshot.status, viewingLive, importing, capturing]);

  return { capturing, autoCapture, setAutoCapture, captureLive };
}

export interface ShotCheck {
  label: string;
  ok: boolean;
  detail: string;
}

export function useCaptureProgress(images: CapturedImage[], spec: TargetSpec) {
  const totalCorners = innerCornerCount(spec);
  const targetReached = images.length >= 15;
  const averageCorners = images.length
    ? images.reduce((sum, image) => sum + image.detection.cornerCount, 0) / images.length
    : 0;

  const coverage: CoverageCell[] = useMemo(() => coverageCounts(images), [images]);
  const coveredCells = coverage.filter((cell) => cell.count > 0).length;
  const poses = useMemo(() => summarizePoses(images, spec), [images, spec]);

  const checks: ShotCheck[] = isCharuco(spec)
    ? [
        {
          label: 'Enough photos to calibrate',
          ok: images.length >= 4,
          detail: '4 minimum · 15–20 recommended',
        },
        {
          label: 'Board seen across the frame',
          ok: coveredCells >= 6,
          detail: `${coveredCells} of 9 regions used`,
        },
        {
          label: 'Sheet rotated',
          ok: poses.rotated > 0,
          detail: 'Vary the angle of the board between shots',
        },
        {
          label: 'Close and distant views',
          ok: poses.closeUp > 0 && poses.distant > 0,
          detail: `${poses.closeUp} close · ${poses.distant} far`,
        },
        {
          label: 'Corners detected on most views',
          ok: averageCorners >= Math.max(8, totalCorners * 0.5),
          detail: `Average ${averageCorners.toFixed(0)} of up to ${totalCorners} ChArUco corners`,
        },
      ]
    : [
        {
          label: 'Enough photos to calibrate',
          ok: images.length >= 4,
          detail: '4 minimum · 15–20 recommended',
        },
        {
          label: 'Board seen across the frame',
          ok: coveredCells >= 7,
          detail: `${coveredCells} of 9 regions used`,
        },
        {
          label: 'Tilted toward the camera',
          ok: poses.tiltedUp + poses.tiltedDown > 0,
          detail: 'Tilt up and down as well as left/right',
        },
        {
          label: 'Sheet rotated',
          ok: poses.rotated > 0,
          detail: 'Rotate the sheet a little between shots',
        },
        {
          label: 'Close and distant views',
          ok: poses.closeUp > 0 && poses.distant > 0,
          detail: `${poses.closeUp} close · ${poses.distant} far`,
        },
      ];

  return { targetReached, averageCorners, coverage, coveredCells, poses, checks };
}
