import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowRight,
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
import { useWorkspace } from '@/app/WorkspaceContext';
import { useVisionEngine } from '@/lib/opencv/useVisionEngine';
import { CameraController, type CameraSnapshot } from '@/lib/camera/CameraController';
import { decodeImageBlob, formatNumber } from '@/lib/images';
import { downloadBlob } from '@/lib/download';
import { aspectMatches, scaleCameraMatrix } from '@/lib/calibration/math';
import { targetLabel } from '@/domain/target';
import { useObjectUrl } from '@/lib/useObjectUrl';
import { cn } from '@/lib/cn';
import type { CalibrationResult } from '@/domain/calibration';
import type { UndistortOutputInfo, RectifierInfo } from '@/domain/engine';

type CompareSource = 'calibration' | 'test' | 'live';

const IDLE_CAMERA: CameraSnapshot = { status: 'idle', devices: [], activeDeviceId: null, error: null };
const LIVE_PROCESS_LONG_EDGE = 1280;

function scaledFrame(width: number, height: number, longEdge: number): { width: number; height: number } {
  const scale = Math.min(1, longEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function downloadFileName(name: string): string {
  const withoutExtension = name.replace(/\.[a-z0-9]+$/i, '');
  const slug = withoutExtension.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'image';
  return `${slug}-undistorted.png`;
}

export function ComparePage() {
  const { workspace, dispatch, compareCalibration } = useWorkspace();
  const engine = useVisionEngine();
  const availableCalibrations = workspace.savedCalibrations;
  const calibration: CalibrationResult | null = compareCalibration;

  const [source, setSource] = useState<CompareSource>('calibration');
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [testBlob, setTestBlob] = useState<Blob | null>(null);
  const [testName, setTestName] = useState<string | null>(null);
  const [alpha, setAlpha] = useState(0);
  const [crop, setCrop] = useState(false);
  const [after, setAfter] = useState<ImageBitmap | null>(null);
  const [afterInfo, setAfterInfo] = useState<UndistortOutputInfo | null>(null);
  const [processing, setProcessing] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement>(null);
  const testInputRef = useRef<HTMLInputElement>(null);

  const [camera] = useState(() => new CameraController());
  const cameraSnapshot = useSyncExternalStore(camera.subscribe, camera.getSnapshot, () => IDLE_CAMERA);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const [liveSize, setLiveSize] = useState<{ width: number; height: number } | null>(null);
  const [rectifier, setRectifier] = useState<RectifierInfo | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveFrames, setLiveFrames] = useState(0);

  const calPhotos = useMemo(
    () => (calibration ? workspace.images.filter((image) => calibration.allImageIds.includes(image.id)) : []),
    [calibration, workspace.images],
  );
  const selectedPhoto = calPhotos.find((image) => image.id === selectedPhotoId) ?? calPhotos[0] ?? null;
  const sourceBlob =
    source === 'calibration' ? (selectedPhoto?.blob ?? null) : source === 'test' ? testBlob : null;
  const beforeUrl = useObjectUrl(sourceBlob);
  const calId = calibration?.id ?? null;
  const engineReady = engine.state.status === 'ready';
  const client = engine.client;

  // Keep the photo / source choices valid when calibration or photos change.
  useEffect(() => {
    if (source === 'calibration' && calPhotos.length === 0) setSource('test');
  }, [calPhotos.length, source]);

  useEffect(() => {
    if (calPhotos.length > 0 && !calPhotos.some((image) => image.id === selectedPhotoId)) {
      setSelectedPhotoId(calPhotos[0]!.id);
    }
  }, [calPhotos, selectedPhotoId]);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setAfterInfo(null);
    setProcessError(null);
    setDownloadNote(null);
  }, [calId]);

  // ---------------------------------------------------------------------------
  // Still comparison (calibration photo or uploaded test photo)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (source === 'live' || !calibration || !sourceBlob || !engineReady) {
      setAfter(null);
      setAfterInfo(null);
      setProcessing(false);
      return;
    }
    let cancelled = false;
    setProcessing(true);
    setProcessError(null);

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const bitmap = await decodeImageBlob(sourceBlob);
          if (cancelled) {
            bitmap.close();
            return;
          }
          if (!aspectMatches(bitmap, calibration.imageSize, 0.01)) {
            bitmap.close();
            throw new Error(
              `This image is ${bitmap.width} × ${bitmap.height} px, which has a different aspect ratio from the calibrated frame (${calibration.imageSize.width} × ${calibration.imageSize.height}). Use a photo with the same aspect ratio from the same camera.`,
            );
          }
          const scaledK = scaleCameraMatrix(calibration.cameraMatrix, calibration.imageSize, {
            width: bitmap.width,
            height: bitmap.height,
          });
          const outcome = await client.undistortStill(bitmap, {
            cameraMatrix: scaledK,
            distortionCoefficients: calibration.distortionCoefficients,
            alpha,
            crop,
          });
          if (cancelled) {
            outcome.image.close();
            return;
          }
          setAfter(outcome.image);
          setAfterInfo(outcome.info);
        } catch (error) {
          if (!cancelled) {
            setProcessError(messageOf(error, 'The image could not be undistorted.'));
            setAfter(null);
            setAfterInfo(null);
          }
        } finally {
          if (!cancelled) setProcessing(false);
        }
      })();
    }, 110);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [alpha, calibration, client, crop, engineReady, source, sourceBlob]);

  // Paint the still "after" bitmap into the shared canvas and release it when
  // it is replaced. In live mode the frame loop draws into this same canvas.
  useEffect(() => {
    const canvas = afterCanvasRef.current;
    if (!canvas) return;
    if (!after) {
      canvas.width = 1;
      canvas.height = 1;
      return;
    }
    // A bitmap can already be closed by a StrictMode double-invoked cleanup.
    if (after.width === 0 || after.height === 0) return;
    canvas.width = after.width;
    canvas.height = after.height;
    const context = canvas.getContext('2d');
    context?.drawImage(after, 0, 0);
    return () => {
      after.close();
    };
  }, [after]);

  // ---------------------------------------------------------------------------
  // Live camera comparison
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (source !== 'live') {
      camera.stop();
      setLiveSize(null);
      setLiveError(null);
      setLiveFrames(0);
    }
  }, [camera, source]);

  useEffect(() => {
    return () => {
      camera.stop();
    };
  }, [camera]);

  useEffect(() => {
    if (source !== 'live' || cameraSnapshot.status !== 'connected') return;
    const video = liveVideoRef.current;
    const stream = camera.getStream();
    if (!video || !stream) return;
    if (video.srcObject !== stream) video.srcObject = stream;
    void video.play().catch(() => {});
  }, [camera, cameraSnapshot.activeDeviceId, cameraSnapshot.status, source]);

  useEffect(() => {
    if (source !== 'live' || cameraSnapshot.status !== 'connected' || !liveSize || !calibration || !engineReady) {
      setRectifier(null);
      setLiveError(null);
      return;
    }
    if (!aspectMatches(liveSize, calibration.imageSize, 0.01)) {
      setRectifier(null);
      setLiveError(
        `The live camera frame (${liveSize.width} × ${liveSize.height}) has a different aspect ratio from this calibration (${calibration.imageSize.width} × ${calibration.imageSize.height}). Pick the matching camera mode or use a still photo with the right aspect ratio.`,
      );
      return;
    }
    let cancelled = false;
    setLiveError(null);
    setAfterInfo(null);
    const frame = scaledFrame(liveSize.width, liveSize.height, LIVE_PROCESS_LONG_EDGE);
    const scaledK = scaleCameraMatrix(calibration.cameraMatrix, calibration.imageSize, frame);
    void client
      .createRectifier({
        cameraMatrix: scaledK,
        distortionCoefficients: calibration.distortionCoefficients,
        alpha,
        crop,
        width: frame.width,
        height: frame.height,
      })
      .then((info) => {
        if (cancelled) {
          void client.disposeRectifier(info.sessionId);
          return;
        }
        setRectifier(info);
        setAfterInfo({
          newCameraMatrix: info.newCameraMatrix,
          roi: info.roi,
          sourceWidth: info.sourceWidth,
          sourceHeight: info.sourceHeight,
          outputWidth: info.outputWidth,
          outputHeight: info.outputHeight,
        });
        setLiveFrames(0);
      })
      .catch((error: unknown) => {
        if (!cancelled) setLiveError(messageOf(error, 'Live undistortion could not be started.'));
      });
    return () => {
      cancelled = true;
    };
  }, [alpha, calibration, client, crop, engineReady, liveSize, source, cameraSnapshot.status]);

  useEffect(() => {
    if (!rectifier) return;
    const sessionId = rectifier.sessionId;
    return () => {
      void client.disposeRectifier(sessionId);
    };
  }, [client, rectifier]);

  useEffect(() => {
    if (source !== 'live' || !rectifier || cameraSnapshot.status !== 'connected' || !engineReady) return;
    let cancelled = false;
    let timer: number | undefined;
    let inFlight = false;
    let frames = 0;

    const tick = async () => {
      if (cancelled || inFlight) return;
      const video = liveVideoRef.current;
      const canvas = afterCanvasRef.current;
      if (!video || !canvas || video.readyState < 2) {
        timer = window.setTimeout(() => void tick(), 120);
        return;
      }
      inFlight = true;
      try {
        const bitmap = await createImageBitmap(video, {
          resizeWidth: rectifier.sourceWidth,
          resizeHeight: rectifier.sourceHeight,
          resizeQuality: 'medium',
        });
        const output = await client.remapFrame(rectifier.sessionId, bitmap);
        if (!cancelled) {
          if (canvas.width !== output.width || canvas.height !== output.height) {
            canvas.width = output.width;
            canvas.height = output.height;
          }
          canvas.getContext('2d')?.drawImage(output, 0, 0);
          frames += 1;
          setLiveFrames(frames);
          setLiveError(null);
          output.close();
        } else {
          output.close();
        }
      } catch (error) {
        if (!cancelled) setLiveError(messageOf(error, 'A live frame could not be processed.'));
      } finally {
        inFlight = false;
        if (!cancelled) timer = window.setTimeout(() => void tick(), 55);
      }
    };
    timer = window.setTimeout(() => void tick(), 40);
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [cameraSnapshot.status, client, engineReady, rectifier, source]);

  // ---------------------------------------------------------------------------
  // Interaction handlers
  // ---------------------------------------------------------------------------
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    setPan({ x: drag.panX + (event.clientX - drag.x), y: drag.panY + (event.clientY - drag.y) });
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer capture may already have been released.
    }
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleTestFile = (file: File | undefined) => {
    if (!file) return;
    setDownloadNote(null);
    setTestBlob(file);
    setTestName(file.name);
    setSource('test');
  };

  const downloadAfter = () => {
    const canvas = afterCanvasRef.current;
    if (!canvas || canvas.width <= 1) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        setDownloadNote('The undistorted image could not be encoded.');
        return;
      }
      const base =
        source === 'calibration'
          ? (selectedPhoto?.name ?? 'calibration-photo')
          : source === 'test'
            ? (testName ?? 'test-photo')
            : 'live-camera';
      downloadBlob(blob, downloadFileName(base));
      setDownloadNote('Undistorted image downloaded.');
    }, 'image/png');
  };

  const setCompareSelection = (value: string) => {
    if (workspace.currentResult?.id === value) {
      dispatch({ type: 'setCompareCalibration', calibrationId: null });
    } else {
      dispatch({ type: 'setCompareCalibration', calibrationId: value });
    }
  };

  const selectedCalibrationValue =
    calibration && workspace.compareCalibrationId !== calibration.id && workspace.currentResult?.id !== calibration.id
      ? calibration.id
      : workspace.compareCalibrationId ?? workspace.currentResult?.id ?? calibration?.id ?? '';

  if (!calibration) {
    return (
      <div className="space-y-6">
        <SectionHeading eyebrow="Step 4 · Compare" title="See the lens distortion disappear." />
        <Panel>
          <EmptyState
            icon={<FlipHorizontal2 className="size-5" aria-hidden />}
            title="No calibration to compare yet"
            action={
              <Button variant="primary" onClick={() => dispatch({ type: 'setStep', step: 'capture' })}>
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

  const afterAspect = afterInfo ? afterInfo.outputWidth / afterInfo.outputHeight : null;
  const liveRectifierActive = source === 'live' && !!rectifier;
  const frameTransform = { transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` };
  const paneBodyClass =
    'relative flex h-[44vh] min-h-[19rem] items-center justify-center overflow-hidden blueprint-well md:h-[56vh]';

  const stageTransformHandlers = zoom > 1
    ? {
        onPointerDown,
        onPointerMove,
        onPointerUp,
        onPointerCancel: onPointerUp,
      }
    : {};

  let beforeContent: ReactNode;
  if (source === 'calibration') {
    beforeContent = beforeUrl ? (
      <img src={beforeUrl} alt="Original calibration source" className="max-h-full max-w-full object-contain" draggable={false} style={frameTransform} />
    ) : null;
  } else if (source === 'test') {
    beforeContent = beforeUrl ? (
      <img src={beforeUrl} alt="Original test source" className="max-h-full max-w-full object-contain" draggable={false} style={frameTransform} />
    ) : (
      <div className="flex max-w-xs flex-col items-center gap-3 px-6 text-center">
        <span className="grid size-11 place-items-center rounded-lg bg-white/[0.05] text-signal-300">
          <ImagePlus className="size-5" aria-hidden />
        </span>
        <p className="text-sm font-medium text-mist-200">Add a test photo</p>
        <p className="text-xs leading-5 text-mist-500">
          Any photo from the same camera and aspect ratio works — a room with straight edges shows the correction best.
        </p>
        <Button variant="secondary" size="sm" icon={<ImagePlus className="size-3.5" aria-hidden />} onClick={() => testInputRef.current?.click()}>
          Choose photo
        </Button>
      </div>
    );
  } else if (cameraSnapshot.status === 'connected') {
    beforeContent = (
      <video
        ref={liveVideoRef}
        className="max-h-full max-w-full object-contain"
        style={frameTransform}
        muted
        playsInline
        autoPlay
        onLoadedMetadata={(event) => {
          const video = event.currentTarget;
          if (video.videoWidth && video.videoHeight) setLiveSize({ width: video.videoWidth, height: video.videoHeight });
        }}
      />
    );
  } else if (cameraSnapshot.status === 'requesting') {
    beforeContent = (
      <div className="flex flex-col items-center gap-2 px-6 text-center">
        <Spinner className="size-5" />
        <p className="text-sm text-mist-300">Waiting for camera permission…</p>
      </div>
    );
  } else {
    beforeContent = (
      <div className="flex max-w-xs flex-col items-center gap-3 px-6 text-center">
        <span className="grid size-11 place-items-center rounded-lg bg-white/[0.05] text-signal-300">
          <CameraOff className="size-5" aria-hidden />
        </span>
        <p className="text-sm font-medium text-mist-200">{cameraSnapshot.error ? cameraSnapshot.error.message : 'Live camera is off'}</p>
        <p className="text-xs leading-5 text-mist-500">
          {cameraSnapshot.error ? cameraSnapshot.error.hint : 'Start the camera to see the calibration applied to every frame.'}
        </p>
        <Button variant="primary" size="sm" icon={<Video className="size-3.5" aria-hidden />} onClick={() => void camera.connect()}>
          Start camera
        </Button>
      </div>
    );
  }

  let afterPlaceholder: ReactNode = null;
  if (source === 'live') {
    if (!liveRectifierActive && !liveError) {
      afterPlaceholder = <p className="px-6 text-center text-xs leading-5 text-mist-500">The corrected live feed appears here once the camera is running.</p>;
    }
  } else if (processing) {
    afterPlaceholder = (
      <span className="flex items-center gap-2 text-sm text-mist-300">
        <Spinner className="size-4" /> Undistorting with cv.undistort…
      </span>
    );
  } else if (!sourceBlob) {
    afterPlaceholder = <p className="px-6 text-center text-xs leading-5 text-mist-500">Choose an image to see the corrected result.</p>;
  } else if (processError) {
    afterPlaceholder = <p className="px-6 text-center text-xs leading-5 text-amber-glow">No corrected image — see the message above.</p>;
  }

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Step 4 · Compare"
        title="The same photo, straightened by OpenCV."
        actions={
          <Badge tone={engineReady ? 'signal' : 'amber'}>
            {engineReady ? (source === 'live' ? 'cv.remap · live' : 'cv.undistort · still') : 'Engine starting'}
          </Badge>
        }
      >
        The left pane is the camera’s original image; the right pane is the same image pushed back to an ideal pinhole
        projection. Straight edges near the frame corners are where the difference shows most.
      </SectionHeading>

      {availableCalibrations.length > 0 && (
        <Panel className="flex flex-wrap items-end gap-4">
          <div className="min-w-[15rem] flex-1">
            <SelectField
              label="Calibration in use"
              value={selectedCalibrationValue}
              onValueChange={setCompareSelection}
              hint="Saved calibrations stay available here even after you clear a workspace."
            >
              {availableCalibrations.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {formatNumber(item.rmsReprojectionError, 2)} px RMS · {item.model}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="flex flex-wrap items-center gap-2 pb-0.5 text-xs text-mist-500">
            <Badge tone="neutral">{targetLabel(calibration.target)}</Badge>
            <Badge tone="neutral">{calibration.target.squareSizeMm} mm squares</Badge>
            <Badge tone="neutral">{formatNumber(calibration.rmsReprojectionError, 3)} px RMS</Badge>
            <span>Calibration frame {calibration.imageSize.width} × {calibration.imageSize.height} px</span>
          </div>
        </Panel>
      )}

      <Panel className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Comparison image source" className="flex flex-wrap gap-1 rounded-lg border border-signal-300/15 bg-ink-950/40 p-1">
            {(
              [
                { id: 'calibration' as const, label: 'Calibration photo', icon: ScanLine, disabled: calPhotos.length === 0 },
                { id: 'test' as const, label: 'Test photo', icon: ImagePlus, disabled: false },
                { id: 'live' as const, label: 'Live camera', icon: Video, disabled: false },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = source === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={tab.disabled}
                  onClick={() => {
                    setSource(tab.id);
                    setDownloadNote(null);
                  }}
                  className={cn(
                    'inline-flex h-9 items-center gap-2 rounded-md px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-35',
                    active ? 'bg-signal-400 text-[#021a30]' : 'text-mist-300 hover:bg-white/[0.06] hover:text-mist-100',
                  )}
                >
                  <Icon className="size-3.5" aria-hidden /> {tab.label}
                </button>
              );
            })}
          </div>

          {source === 'calibration' && calPhotos.length > 0 && (
            <SelectField
              aria-label="Calibration photo"
              value={selectedPhoto?.id ?? ''}
              onValueChange={setSelectedPhotoId}
              className="h-9 min-w-[12rem] max-w-[18rem] rounded-md text-xs"
            >
              {calPhotos.map((image, index) => (
                <option key={image.id} value={image.id}>
                  {String(index + 1).padStart(2, '0')} · {image.name}
                </option>
              ))}
            </SelectField>
          )}

          {source === 'test' && (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={<ImagePlus className="size-3.5" aria-hidden />}
                onClick={() => testInputRef.current?.click()}
              >
                {testBlob ? 'Choose another photo' : 'Choose photo'}
              </Button>
              {testName && <span className="max-w-[14rem] truncate text-xs text-mist-400">{testName}</span>}
            </>
          )}
          <input
            ref={testInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              handleTestFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />

          {source === 'live' && (
            <>
              {cameraSnapshot.status === 'connected' ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-xs text-signal-300">
                    <span className="size-1.5 animate-pulse rounded-full bg-signal-400" />
                    {liveRectifierActive ? 'Live undistortion running' : cameraSnapshot.status === 'connected' ? 'Camera connected' : ''}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => camera.stop()}>
                    Stop camera
                  </Button>
                </>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Camera className="size-3.5" aria-hidden />}
                  loading={cameraSnapshot.status === 'requesting'}
                  onClick={() => void camera.connect()}
                >
                  Start camera
                </Button>
              )}
            </>
          )}
          <span className="ml-auto text-xs text-mist-500">
            {source === 'calibration'
              ? selectedPhoto
                ? `${selectedPhoto.width} × ${selectedPhoto.height} px original`
                : 'No calibration photos left in this workspace'
              : source === 'test'
                ? testBlob
                  ? 'Original photo on the left, corrected on the right'
                  : 'Pick a photo with the same aspect ratio'
                : liveSize
                  ? `Camera ${liveSize.width} × ${liveSize.height} px`
                  : liveRectifierActive
                    ? 'Dropping stale frames when the worker is busy'
                    : 'Processing at up to 1280 px for smooth preview'}
          </span>
        </div>

        {(processError || liveError) && (
          <Alert tone="warning" icon={<AlertTriangle className="size-4" />} title="Could not show the corrected image">
            {processError ?? liveError}
          </Alert>
        )}
        {source === 'test' && (
          <p className="flex items-start gap-2 text-xs leading-5 text-mist-500">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Use a photo from the same camera, lens and aspect ratio as the calibration. A newly captured room or desk
            scene works best because straight edges are easy to compare. Avoid screenshots or cropped photos.
          </p>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <figure className="overflow-hidden rounded-lg border border-signal-300/15 bg-ink-950/45">
            <figcaption className="flex items-center justify-between gap-2 border-b border-signal-300/15 px-4 py-2.5">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-mist-300">
                <span className="size-1.5 rounded-[1px] bg-mist-400" /> Before · original
              </span>
              <span className="truncate text-[0.68rem] text-mist-500">
                {source === 'test' && testName ? testName : source === 'live' ? 'Raw camera frame' : selectedPhoto?.name ?? 'Original'}
              </span>
            </figcaption>
            <div
              className={cn(paneBodyClass, zoom > 1 && (dragging ? 'cursor-grabbing' : 'cursor-grab'))}
              style={{ touchAction: zoom > 1 ? 'none' : 'auto' }}
              {...stageTransformHandlers}
            >
              {beforeContent}
            </div>
          </figure>

          <figure className="overflow-hidden rounded-lg border border-signal-400/20 bg-ink-950/45">
            <figcaption className="flex items-center justify-between gap-2 border-b border-signal-300/15 px-4 py-2.5">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-signal-300">
                <span className="size-1.5 rounded-[1px] bg-signal-400" /> After · undistorted
              </span>
              <span className="num truncate text-[0.68rem] text-mist-500">
                {afterInfo ? `${afterInfo.outputWidth} × ${afterInfo.outputHeight} px` : source === 'live' && liveFrames > 0 ? `${liveFrames} frames` : 'Waiting'}
              </span>
            </figcaption>
            <div
              className={cn(paneBodyClass, zoom > 1 && (dragging ? 'cursor-grabbing' : 'cursor-grab'))}
              style={{ touchAction: zoom > 1 ? 'none' : 'auto' }}
              {...stageTransformHandlers}
            >
              <canvas
                ref={afterCanvasRef}
                aria-label="Undistorted comparison image"
                className={cn('max-h-full max-w-full object-contain', afterPlaceholder && 'hidden')}
                style={afterAspect ? frameTransform : undefined}
              />
              {afterPlaceholder && <div className="pointer-events-none absolute inset-0 flex items-center justify-center">{afterPlaceholder}</div>}
            </div>
          </figure>
        </div>

        <div className="grid gap-5 rounded-lg border border-signal-300/15 bg-ink-950/35 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
          <div className="space-y-4">
            <Slider
              label="Field of view ↔ black borders (alpha)"
              value={alpha}
              min={0}
              max={1}
              step={0.01}
              onChange={setAlpha}
              format={(value) => value.toFixed(2)}
              hint="0 keeps as much of the frame as possible without empty corners. 1 keeps every source pixel and allows black borders."
            />
            <Checkbox
              label="Crop to valid pixels"
              checked={crop}
              onChange={setCrop}
              hint="Trim the output to the largest rectangle that contains only real source pixels. Useful for edge inspection and exports."
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[0.82rem] font-medium text-mist-200">Zoom & pan</span>
              <span className="num text-xs text-signal-300">{zoom.toFixed(2)}×</span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                aria-label="Zoom out"
                onClick={() => {
                  setZoom((value) => Math.max(1, Number((value - 0.25).toFixed(2))));
                  setPan({ x: 0, y: 0 });
                }}
                disabled={zoom <= 1}
              >
                <Minus className="size-3.5" aria-hidden />
              </Button>
              <input
                type="range"
                aria-label="Zoom level"
                min={1}
                max={4}
                step={0.05}
                value={zoom}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setZoom(next);
                  if (next === 1) setPan({ x: 0, y: 0 });
                }}
                className="range-signal w-full cursor-pointer"
                style={{ '--range-progress': `${((zoom - 1) / 3) * 100}%` } as React.CSSProperties}
              />
              <Button
                variant="secondary"
                size="sm"
                aria-label="Zoom in"
                onClick={() => setZoom((value) => Math.min(4, Number((value + 0.25).toFixed(2))))}
                disabled={zoom >= 4}
              >
                <Plus className="size-3.5" aria-hidden />
              </Button>
              <Button variant="ghost" size="sm" onClick={resetView} disabled={zoom === 1 && pan.x === 0 && pan.y === 0}>
                Reset
              </Button>
            </div>
            <p className="text-xs leading-5 text-mist-500">
              Both panes zoom and pan together. At 1× the whole frame is visible; zoom in and drag to inspect the corners
              where distortion is strongest.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Button
              variant="primary"
              icon={<Download className="size-4" aria-hidden />}
              onClick={downloadAfter}
              disabled={source !== 'live' ? !after || processing : !liveRectifierActive || liveFrames === 0}
            >
              Download undistorted
            </Button>
            <Button
              variant="secondary"
              iconAfter={<ArrowRight className="size-4" aria-hidden />}
              onClick={() => dispatch({ type: 'setStep', step: 'calibrate' })}
              disabled={workspace.currentResult?.id !== calibration.id}
            >
              Back to results
            </Button>
          </div>
        </div>
        {downloadNote && (
          <Alert tone="success" icon={<Check className="size-4" />}>
            {downloadNote}
          </Alert>
        )}
      </Panel>

      <div className="grid gap-5 lg:grid-cols-3">
        <Panel className="space-y-2">
          <p className="eyebrow">How it works</p>
          <h3 className="text-base font-semibold">One function, straight lines</h3>
          <p className="text-sm leading-6 text-mist-400">
            Stills are passed through <span className="font-mono text-xs text-mist-200">cv.undistort</span> with your camera
            matrix and distortion coefficients. The same call is behind Python’s <span className="font-mono text-xs text-mist-200">cv2.undistort</span>.
            Output pixels that have no source land show as black unless you raise alpha or crop.
          </p>
        </Panel>
        <Panel className="space-y-2">
          <p className="eyebrow">Live video</p>
          <h3 className="text-base font-semibold">Maps once, remaps every frame</h3>
          <p className="text-sm leading-6 text-mist-400">
            For video, OpenCV computes undistortion maps with <span className="font-mono text-xs text-mist-200">initUndistortRectifyMap</span>{' '}
            once for the selected alpha. Each camera frame is then resampled with <span className="font-mono text-xs text-mist-200">remap</span> in
            the worker, dropping frames whenever processing falls behind.
          </p>
        </Panel>
        <Panel className="space-y-2">
          <p className="eyebrow">When to re-calibrate</p>
          <h3 className="text-base font-semibold">A calibration belongs to one lens setup</h3>
          <p className="text-sm leading-6 text-mist-400">
            Changing zoom, focus mode, resolution, aspect ratio, stabilisation or camera means a new calibration. If you
            switch to a different lens or camera here, expect the correction to be wrong.
          </p>
        </Panel>
      </div>
    </div>
  );
}

