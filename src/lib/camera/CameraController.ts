import { CameraError, cameraSupportError, toCameraError } from './errors';
import { applyProfile, automatic, frameConstraints, type CameraProfile } from './settings';

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
}

export type CameraConnectionStatus = 'idle' | 'requesting' | 'connected' | 'error';

export interface CameraSnapshot {
  status: CameraConnectionStatus;
  devices: CameraDeviceInfo[];
  activeDeviceId: string | null;
  error: CameraError | null;
  profile?: CameraProfile;
  settingsWarning?: string;
}

const LAST_DEVICE_KEY = 'camera-calibration-lab:last-camera';
// Reuse the same optics and frame format in Capture and Live Compare for this tab.
const profiles = new Map<string, CameraProfile>();

function readLastDeviceId(): string | null {
  try {
    return window.localStorage.getItem(LAST_DEVICE_KEY);
  } catch {
    return null;
  }
}

function writeLastDeviceId(deviceId: string): void {
  try {
    window.localStorage.setItem(LAST_DEVICE_KEY, deviceId);
  } catch {
    // Storage can be unavailable in private contexts; not essential.
  }
}

function sortDevices(devices: CameraDeviceInfo[]): CameraDeviceInfo[] {
  // Prefer the rear camera on phones and avoid virtual/OBS cameras when a
  // real camera is available. Labels are empty until permission is granted.
  const score = (label: string): number => {
    const lower = label.toLowerCase();
    if (lower.includes('back') || lower.includes('rear') || lower.includes('environment')) return 0;
    if (lower.includes('obs') || lower.includes('virtual') || lower.includes('snap')) return 3;
    return 1;
  };
  return [...devices].sort((a, b) => score(a.label) - score(b.label));
}

/**
 * Owns camera permission, device enumeration and a single MediaStream.
 * React components subscribe through useCamera; this class keeps browser
 * quirks in one imperative boundary.
 */
export class CameraController {
  private stream: MediaStream | null = null;
  private snapshot: CameraSnapshot = {
    status: 'idle',
    devices: [],
    activeDeviceId: null,
    error: null,
  };
  private listeners = new Set<() => void>();
  private deviceChangeHandler = () => {
    void this.refreshDevices();
  };
  private listening = false;
  private generation = 0;

  getSnapshot = (): CameraSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  private setSnapshot(patch: Partial<CameraSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.emit();
  }

  private ensureDeviceListener(): void {
    if (this.listening || typeof navigator === 'undefined' || !navigator.mediaDevices) return;
    navigator.mediaDevices.addEventListener?.('devicechange', this.deviceChangeHandler);
    this.listening = true;
  }

  private removeDeviceListener(): void {
    if (!this.listening || typeof navigator === 'undefined' || !navigator.mediaDevices) return;
    navigator.mediaDevices.removeEventListener?.('devicechange', this.deviceChangeHandler);
    this.listening = false;
  }

  async listDevices(): Promise<CameraDeviceInfo[]> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return [];
    const all = await navigator.mediaDevices.enumerateDevices();
    return sortDevices(
      all
        .filter((device) => device.kind === 'videoinput')
        .map((device, index) => ({
          deviceId: device.deviceId,
          label: device.label || `Camera ${index + 1}`,
        })),
    );
  }

  async refreshDevices(): Promise<void> {
    const devices = await this.listDevices();
    const active = this.snapshot.activeDeviceId;
    if (active && !devices.some((device) => device.deviceId === active) && this.stream) {
      // The active camera disappeared (unplugged). Stop and surface an error.
      this.stopStream();
      this.setSnapshot({
        status: 'error',
        devices,
        activeDeviceId: null,
        error: new CameraError(
          'not-found',
          'The active camera was disconnected.',
          'Reconnect it and choose a camera again, or keep using the photos you already captured.',
        ),
      });
      return;
    }
    this.setSnapshot({ devices, activeDeviceId: active && devices.some((device) => device.deviceId === active) ? active : null });
  }

  private stopStream(): void {
    if (!this.stream) return;
    for (const track of this.stream.getTracks()) track.stop();
    this.stream = null;
  }

  private async openStream(deviceId?: string): Promise<MediaStream> {
    const video = frameConstraints(automatic);
    if (deviceId) {
      video.deviceId = { exact: deviceId };
    } else {
      video.facingMode = { ideal: 'environment' };
    }
    return navigator.mediaDevices.getUserMedia({ video, audio: false });
  }

  async connect(preferredDeviceId?: string): Promise<MediaStream | null> {
    const generation = ++this.generation;
    const supportError = cameraSupportError();
    if (supportError) {
      this.setSnapshot({ status: 'error', error: supportError });
      return null;
    }
    this.ensureDeviceListener();
    this.setSnapshot({ status: 'requesting', error: null, profile: undefined, settingsWarning: undefined });

    const stored = readLastDeviceId();
    const devicesBefore = await this.listDevices().catch(() => [] as CameraDeviceInfo[]);
    if (generation !== this.generation) return null;
    const savedId = preferredDeviceId ?? stored;
    const chooseSaved = savedId && (devicesBefore.length === 0 || devicesBefore.some((d) => d.deviceId === savedId));

    try {
      this.stopStream();
      let stream: MediaStream;
      try {
        stream = await this.openStream(chooseSaved ? savedId ?? undefined : undefined);
      } catch (error) {
        // A stale deviceId should not block the default camera.
        if (generation !== this.generation) return null;
        if (chooseSaved && preferredDeviceId === undefined) {
          stream = await this.openStream();
        } else {
          throw error;
        }
      }
      if (generation !== this.generation) {
        for (const track of stream.getTracks()) track.stop();
        return null;
      }
      this.stream = stream;
      const devices = await this.listDevices();
      if (generation !== this.generation) return null;
      const track = stream.getVideoTracks()[0];
      const settings = track?.getSettings();
      const activeDeviceId =
        settings?.deviceId ?? (chooseSaved ? savedId ?? null : null) ?? devices[0]?.deviceId ?? null;
      if (activeDeviceId) writeLastDeviceId(activeDeviceId);
      let profile = activeDeviceId ? profiles.get(activeDeviceId) : undefined;
      let settingsWarning: string | undefined;
      if (profile && track) {
        try {
          await applyProfile(track, profile);
        } catch {
          profile = undefined;
          settingsWarning = 'Couldn’t restore your camera settings. Check the camera before continuing.';
        }
      }
      if (generation !== this.generation) return null;
      this.setSnapshot({ status: 'connected', devices, activeDeviceId, error: null, profile, settingsWarning });
      return stream;
    } catch (error) {
      // A newer connect()/stop() superseded this attempt; its state wins.
      if (generation !== this.generation) return null;
      this.stopStream();
      this.setSnapshot({ status: 'error', activeDeviceId: null, error: toCameraError(error) });
      return null;
    }
  }

  async switchTo(deviceId: string): Promise<MediaStream | null> {
    return this.connect(deviceId);
  }

  async configure(profile: CameraProfile): Promise<void> {
    const generation = this.generation;
    const track = this.stream?.getVideoTracks()[0];
    if (!track || this.snapshot.status !== 'connected') throw new Error('Reconnect the camera first.');
    const previous = this.snapshot.profile ?? automatic;
    const initial = track.getSettings();
    try {
      await applyProfile(track, profile);
    } catch {
      if (generation !== this.generation) return;
      // A second constraint call can fail after the resolution already changed.
      const restore = Object.fromEntries(Object.entries(initial).filter(([key]) => key in profile.image));
      try {
        await applyProfile(track, { ...previous, image: { ...restore, ...previous.image } });
      } catch {
        if (generation === this.generation) this.setSnapshot({ settingsWarning: 'Reconnect the camera to restore its previous settings.' });
      }
      throw new Error('The camera couldn’t use that combination. Try a lower resolution, a different frame rate or automatic settings.');
    }
    if (generation !== this.generation) return;
    if (this.snapshot.activeDeviceId) profiles.set(this.snapshot.activeDeviceId, profile);
    this.setSnapshot({ profile, settingsWarning: undefined });
  }

  getStream(): MediaStream | null {
    return this.stream;
  }

  stop(): void {
    this.generation += 1;
    this.stopStream();
    this.removeDeviceListener();
    if (this.snapshot.status !== 'idle') {
      this.setSnapshot({ status: 'idle', activeDeviceId: null, error: null });
    }
  }

  dispose(): void {
    this.stop();
    this.listeners.clear();
  }
}

/**
 * Capture a full still image. Uses ImageCapture.takePhoto when available so
 * desktop/Android cameras can deliver a higher-quality still than the preview
 * track; otherwise falls back to a canvas frame at the track's resolution.
 */
export async function captureStillFromVideo(
  video: HTMLVideoElement,
  stream: MediaStream | null,
  resolution?: string,
): Promise<Blob> {
  const track = stream?.getVideoTracks()[0];
  if (resolution && `${video.videoWidth}x${video.videoHeight}` !== resolution) {
    throw new Error('The camera is switching resolution. Wait for the preview to update and try again.');
  }
  if (!resolution && track && typeof ImageCapture !== 'undefined') {
    try {
      const capture = new ImageCapture(track);
      const blob = await capture.takePhoto();
      if (blob.size > 0) return blob;
    } catch {
      // Fall through to the video-frame grab. Some browsers expose
      // ImageCapture but reject takePhoto on particular cameras.
    }
  }
  if (!video.videoWidth || !video.videoHeight) {
    throw new Error('The camera preview is not ready yet. Wait a moment and try again.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is not available in this browser.');
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
  if (!blob) throw new Error('The camera frame could not be encoded.');
  return blob;
}
