import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type RefObject,
} from 'react';
import type { CalibrationResult } from '@/features/calibrate/calibration';
import type { CapturedImage } from '@/features/capture/capture';
import type { RectifierInfo, UndistortOutputInfo } from '@/features/engine';
import type { PersistedWorkspace } from '@/features/workspace';
import { CameraController, type CameraSnapshot } from '@/lib/camera/CameraController';
import { aspectMatches, scaleCameraMatrix } from '@/lib/calibration/math';
import { errorMessage } from '@/lib/errors';
import { decodeImageBlob, fitLongEdge } from '@/lib/images';
import type { VisionClient } from '@/lib/opencv/client';
import { downloadBlob } from '@/lib/download';
import { useObjectUrl } from '@/lib/useObjectUrl';

export type CompareSource = 'calibration' | 'test' | 'live';

const IDLE_CAMERA: CameraSnapshot = { status: 'idle', devices: [], activeDeviceId: null, error: null };
const LIVE_PROCESS_LONG_EDGE = 1280;

function downloadFileName(name: string): string {
  const withoutExtension = name.replace(/\.[a-z0-9]+$/i, '');
  const slug =
    withoutExtension
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'image';
  return `${slug}-undistorted.png`;
}

/** Alpha/crop settings configure both the still and live undistortion paths. */
export function useDistortionSettings() {
  const [alpha, setAlpha] = useState(0);
  const [crop, setCrop] = useState(false);
  return { alpha, setAlpha, crop, setCrop };
}

export function useCompareSources({
  workspace,
  calibration,
}: {
  workspace: PersistedWorkspace;
  calibration: CalibrationResult | null;
}) {
  const [source, setSource] = useState<CompareSource>('calibration');
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [testBlob, setTestBlob] = useState<Blob | null>(null);
  const [testName, setTestName] = useState<string | null>(null);

  const calPhotos = useMemo(
    () => (calibration ? workspace.images.filter((image) => calibration.allImageIds.includes(image.id)) : []),
    [calibration, workspace.images],
  );
  const selectedPhoto = calPhotos.find((image) => image.id === selectedPhotoId) ?? calPhotos[0] ?? null;
  const sourceBlob =
    source === 'calibration' ? (selectedPhoto?.blob ?? null) : source === 'test' ? testBlob : null;
  const beforeUrl = useObjectUrl(sourceBlob);

  // Keep the photo / source choices valid when calibration or photos change.
  useEffect(() => {
    if (source === 'calibration' && calPhotos.length === 0) setSource('test');
  }, [calPhotos.length, source]);

  useEffect(() => {
    if (calPhotos.length > 0 && !calPhotos.some((image) => image.id === selectedPhotoId)) {
      setSelectedPhotoId(calPhotos[0]!.id);
    }
  }, [calPhotos, selectedPhotoId]);

  const chooseTestFile = useCallback((file: File | undefined) => {
    if (!file) return;
    setTestBlob(file);
    setTestName(file.name);
    setSource('test');
  }, []);

  return {
    source,
    setSource,
    calPhotos,
    selectedPhoto,
    selectedPhotoId,
    setSelectedPhotoId,
    testBlob,
    testName,
    sourceBlob,
    beforeUrl,
    chooseTestFile,
  };
}

export function useStillUndistortion({
  calibration,
  source,
  sourceBlob,
  engineReady,
  client,
  alpha,
  crop,
}: {
  calibration: CalibrationResult | null;
  source: CompareSource;
  sourceBlob: Blob | null;
  engineReady: boolean;
  client: VisionClient;
  alpha: number;
  crop: boolean;
}) {
  const [after, setAfter] = useState<ImageBitmap | null>(null);
  const [afterInfo, setAfterInfo] = useState<UndistortOutputInfo | null>(null);
  const [processing, setProcessing] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);
  const calId = calibration?.id ?? null;

  useEffect(() => {
    setAfterInfo(null);
    setProcessError(null);
  }, [calId]);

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
            const { width, height } = bitmap;
            bitmap.close();
            throw new Error(
              `This image (${width} × ${height} px) has a different aspect ratio from the calibration (${calibration.imageSize.width} × ${calibration.imageSize.height}). Choose a photo with the same proportions from the same camera.`,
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
            setProcessError(errorMessage(error, 'The image could not be undistorted.'));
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

  return { after, afterInfo, processing, processError };
}

/** Paint the still "after" bitmap into the shared canvas and release it when it is replaced. */
export function useAfterBitmapPaint(
  after: ImageBitmap | null,
  afterCanvasRef: RefObject<HTMLCanvasElement | null>,
) {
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
  }, [after, afterCanvasRef]);
}

export function useLiveCompare({
  source,
  calibration,
  engineReady,
  client,
  alpha,
  crop,
  afterCanvasRef,
}: {
  source: CompareSource;
  calibration: CalibrationResult | null;
  engineReady: boolean;
  client: VisionClient;
  alpha: number;
  crop: boolean;
  afterCanvasRef: RefObject<HTMLCanvasElement | null>;
}) {
  const [camera] = useState(() => new CameraController());
  const cameraSnapshot = useSyncExternalStore(
    camera.subscribe,
    camera.getSnapshot,
    () => IDLE_CAMERA,
  );
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const [liveSize, setLiveSize] = useState<{ width: number; height: number } | null>(null);
  const [rectifier, setRectifier] = useState<RectifierInfo | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveFrames, setLiveFrames] = useState(0);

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
        `The live video (${liveSize.width} × ${liveSize.height}) has a different aspect ratio from this calibration (${calibration.imageSize.width} × ${calibration.imageSize.height}). Choose Test photo and upload an image with the same proportions as the calibration.`,
      );
      return;
    }
    let cancelled = false;
    setLiveError(null);
    const frame = fitLongEdge(liveSize.width, liveSize.height, LIVE_PROCESS_LONG_EDGE);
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
        setLiveFrames(0);
      })
      .catch((error: unknown) => {
        if (!cancelled) setLiveError(errorMessage(error, 'Live undistortion could not be started.'));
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
        if (!cancelled) setLiveError(errorMessage(error, 'A live frame could not be processed.'));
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
  }, [afterCanvasRef, cameraSnapshot.status, client, engineReady, rectifier, source]);

  const afterInfo: UndistortOutputInfo | null = rectifier
    ? {
        newCameraMatrix: rectifier.newCameraMatrix,
        roi: rectifier.roi,
        sourceWidth: rectifier.sourceWidth,
        sourceHeight: rectifier.sourceHeight,
        outputWidth: rectifier.outputWidth,
        outputHeight: rectifier.outputHeight,
      }
    : null;

  return {
    camera,
    cameraSnapshot,
    liveVideoRef,
    liveSize,
    setLiveSize,
    rectifier,
    afterInfo,
    liveError,
    liveFrames,
  };
}

export function useCompareView(calId: string | null) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [calId]);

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

  const zoomOut = () => {
    setZoom((value) => Math.max(1, Number((value - 0.25).toFixed(2))));
    setPan({ x: 0, y: 0 });
  };

  const zoomIn = () => {
    setZoom((value) => Math.min(4, Number((value + 0.25).toFixed(2))));
  };

  const setZoomLevel = (next: number) => {
    setZoom(next);
    if (next === 1) setPan({ x: 0, y: 0 });
  };

  const stageTransformHandlers =
    zoom > 1
      ? {
          onPointerDown,
          onPointerMove,
          onPointerUp,
          onPointerCancel: onPointerUp,
          onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
            const dx = event.key === 'ArrowLeft' ? -30 : event.key === 'ArrowRight' ? 30 : 0;
            const dy = event.key === 'ArrowUp' ? -30 : event.key === 'ArrowDown' ? 30 : 0;
            if (!dx && !dy) return;
            event.preventDefault();
            setPan(({ x, y }) => ({ x: x + dx, y: y + dy }));
          },
        }
      : {};

  return {
    zoom,
    pan,
    dragging,
    resetView,
    zoomOut,
    zoomIn,
    setZoomLevel,
    stageTransformHandlers,
    canReset: zoom === 1 && pan.x === 0 && pan.y === 0,
  };
}

export function useCompareDownload({
  source,
  selectedPhoto,
  testName,
  afterCanvasRef,
  calId,
}: {
  source: CompareSource;
  selectedPhoto: CapturedImage | null;
  testName: string | null;
  afterCanvasRef: RefObject<HTMLCanvasElement | null>;
  calId: string | null;
}) {
  const [downloadNote, setDownloadNote] = useState<string | null>(null);

  useEffect(() => {
    setDownloadNote(null);
  }, [calId]);

  const clearDownloadNote = useCallback(() => setDownloadNote(null), []);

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

  return { downloadNote, clearDownloadNote, downloadAfter };
}
