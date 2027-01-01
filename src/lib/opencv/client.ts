import * as Comlink from 'comlink';
import type {
  CalibrationRequest,
  DetectBoardRequest,
  DetectBoardResult,
  EngineInfo,
  InitEngineOptions,
  RawCalibrationSolution,
  RectifierInfo,
  RenderCharucoRequest,
  RenderedCharucoSheet,
  UndistortOutputInfo,
  UndistortSettings,
  VisionWorkerApi,
} from '@/features/engine';
import { errorMessage } from '@/lib/errors';

export type VisionStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface VisionState {
  status: VisionStatus;
  info?: EngineInfo;
  error?: string;
}

type Listener = (state: VisionState) => void;

function engineBaseUrl(): string {
  // Served from the app's public directory. new URL respects <base> and the
  // deployment sub-path without hard-coding the origin.
  return new URL('opencv/4.13.0', document.baseURI).href.replace(/\/$/, '');
}


function withTimeout<T>(promise: Promise<T>, milliseconds: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), milliseconds);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

export function preferredEngineVariant(): 'threaded' | 'single' {
  const isolated = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated;
  return isolated && typeof SharedArrayBuffer !== 'undefined' ? 'threaded' : 'single';
}

/**
 * Main-thread facade for the vision worker. The worker is created lazily and
 * owns all OpenCV/WASM state. Heavy calls are plain Comlink RPCs.
 */
export class VisionClient {
  private worker: Worker | null = null;
  private api: Comlink.Remote<VisionWorkerApi> | null = null;
  private initPromise: Promise<EngineInfo> | null = null;
  private state: VisionState = { status: 'idle' };
  private listeners = new Set<Listener>();
  private generation = 0;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = (): VisionState => this.state;

  private setState(next: VisionState): void {
    this.state = next;
    for (const listener of this.listeners) listener(next);
  }

  private spawnWorker(): Comlink.Remote<VisionWorkerApi> {
    this.worker = new Worker(new URL('../../workers/vision.worker.ts', import.meta.url), {
      type: 'classic',
      name: 'vision-engine',
    });
    return Comlink.wrap<VisionWorkerApi>(this.worker);
  }

  async init(): Promise<EngineInfo> {
    if (this.initPromise) return this.initPromise;
    const generation = ++this.generation;
    this.setState({ status: 'loading' });
    const promise = this.initialize(generation).catch((error: unknown) => {
      if (this.generation === generation) {
        this.initPromise = null;
        const message = errorMessage(error, String(error));
        this.setState({ status: 'error', error: message });
        this.disposeWorker();
      }
      throw error;
    });
    this.initPromise = promise;
    return promise;
  }

  private async initialize(generation: number): Promise<EngineInfo> {
    const preferThreaded = preferredEngineVariant() === 'threaded';
    const firstApi = this.spawnWorker();
    this.api = firstApi;
    const options: InitEngineOptions = { engineBaseUrl: engineBaseUrl(), preferThreaded };
    try {
      // A threaded worker whose nested pthread scripts fail to load can hang
      // forever (no rejection from Emscripten). Time it out so the single-thread
      // fallback still gets a chance instead of leaving the app stuck on
      // "Starting OpenCV…".
      const info = await withTimeout(
        firstApi.init(options),
        preferThreaded ? 15_000 : 60_000,
        'The multi-threaded OpenCV engine did not start in time.',
      );
      if (this.generation !== generation) throw new Error('Engine was restarted while loading.');
      this.setState({ status: 'ready', info });
      return info;
    } catch (threadedError) {
      if (!preferThreaded) throw threadedError;
      // Cross-origin isolation can be present while the threaded runtime
      // still fails (for example an embedded webview). Recreate the worker
      // cleanly and fall back to the single-threaded engine.
      if (this.generation !== generation) throw threadedError;
      this.disposeWorker();
      const fallbackApi = this.spawnWorker();
      this.api = fallbackApi;
      const info = await withTimeout(
        fallbackApi.init({ ...options, preferThreaded: false }),
        20_000,
        'The OpenCV engine did not start in time.',
      );
      if (this.generation !== generation) throw new Error('Engine was restarted while loading.', { cause: threadedError });
      this.setState({ status: 'ready', info });
      return info;
    }
  }

  private requireApi(): Comlink.Remote<VisionWorkerApi> {
    if (!this.api) throw new Error('Vision engine has not been initialised yet.');
    return this.api;
  }

  async ensureReady(): Promise<EngineInfo> {
    if (this.state.status === 'ready' && this.state.info) return this.state.info;
    return this.init();
  }

  async detectBoard(image: ImageBitmap, request: DetectBoardRequest): Promise<DetectBoardResult> {
    return this.requireApi().detectBoard(Comlink.transfer(image, [image]), request);
  }

  async renderCharucoSheet(request: RenderCharucoRequest): Promise<RenderedCharucoSheet> {
    return this.requireApi().renderCharucoSheet(request);
  }

  async calibrate(request: CalibrationRequest): Promise<RawCalibrationSolution> {
    return this.requireApi().calibrate(request);
  }

  async undistortStill(
    image: ImageBitmap,
    settings: UndistortSettings,
  ): Promise<{ image: ImageBitmap; info: UndistortOutputInfo }> {
    return this.requireApi().undistortStill(Comlink.transfer(image, [image]), settings);
  }

  async createRectifier(
    settings: UndistortSettings & { width: number; height: number },
  ): Promise<RectifierInfo> {
    return this.requireApi().createRectifier(settings);
  }

  async remapFrame(sessionId: string, image: ImageBitmap): Promise<ImageBitmap> {
    return this.requireApi().remapFrame(sessionId, Comlink.transfer(image, [image]));
  }

  async disposeRectifier(sessionId: string): Promise<void> {
    if (!this.api) return;
    await this.api.disposeRectifier(sessionId);
  }

  /**
   * The only blocking call is calibration inside WASM. Terminating the worker
   * is the reliable way to cancel it; callers can call init() again afterwards.
   */
  cancelPendingWork(): void {
    this.generation += 1;
    this.disposeWorker();
    this.initPromise = null;
    this.setState({ status: 'idle' });
  }

  private disposeWorker(): void {
    this.worker?.terminate();
    this.worker = null;
    this.api = null;
  }

  dispose(): void {
    this.generation += 1;
    this.disposeWorker();
    this.initPromise = null;
    this.setState({ status: 'idle' });
  }
}

let sharedClient: VisionClient | null = null;

export function getVisionClient(): VisionClient {
  sharedClient ??= new VisionClient();
  return sharedClient;
}
