// Image Capture extensions are only exposed by some camera/browser pairs.
export const adjustments = {
  focusDistance: 'Focus distance',
  exposureTime: 'Exposure time',
  exposureCompensation: 'Exposure compensation',
  brightness: 'Brightness',
  contrast: 'Contrast',
  sharpness: 'Sharpness',
  zoom: 'Zoom',
};

type Adjustment = keyof typeof adjustments;
type Mode = 'focusMode' | 'exposureMode';
type ImageSettings = Partial<Record<Adjustment, number> & Record<Mode, string>>;
type Range = { min: number; max: number; step: number };
export type CameraCapabilities = MediaTrackCapabilities & Partial<Record<Adjustment, Range> & Record<Mode, string[]>>;
export type CameraValues = MediaTrackSettings & ImageSettings;

export interface CameraProfile {
  resolution: string;
  frameRate: number;
  image: ImageSettings;
}

export const automatic: CameraProfile = { resolution: '', frameRate: 0, image: {} };

export function cameraOptions(track: MediaStreamTrack) {
  const caps: CameraCapabilities = track.getCapabilities?.() ?? {};
  const current: CameraValues = track.getSettings();
  const sizes = [[640, 480], [800, 600], [1024, 768], [1280, 720], [1280, 960], [1600, 1200],
    [1920, 1080], [1920, 1440], [2560, 1440], [2560, 1920], [3840, 2160]] as [number, number][];
  if (current.width && current.height) sizes.push([current.width, current.height]);
  if (caps.width?.max && caps.height?.max) sizes.push([caps.width.max, caps.height.max]);
  const resolutions = [...new Set(sizes.filter(([w, h]) =>
    w >= (caps.width?.min ?? 320) && w <= (caps.width?.max ?? Infinity) &&
    h >= (caps.height?.min ?? 240) && h <= (caps.height?.max ?? Infinity),
  ).map(([w, h]) => `${w}x${h}`))];
  const rates = [...new Set([15, 20, 24, 25, 30, 50, 60, 120, caps.frameRate?.max ?? 0])]
    .filter((rate) => rate > 0 && rate >= (caps.frameRate?.min ?? 1) && rate <= (caps.frameRate?.max ?? 60));
  return { caps, current, resolutions, rates };
}

export function frameConstraints(profile: CameraProfile): MediaTrackConstraints {
  const [width, height] = profile.resolution.split('x').map(Number);
  return {
    width: width ? { exact: width } : { ideal: 2560 },
    height: height ? { exact: height } : { ideal: 1440 },
    frameRate: profile.frameRate ? { exact: profile.frameRate } : { ideal: 30 },
  };
}

export async function applyProfile(track: MediaStreamTrack, profile: CameraProfile) {
  await track.applyConstraints(frameConstraints(profile));
  // Chromium requires camera controls and video format in separate calls.
  if (Object.keys(profile.image).length) {
    await track.applyConstraints({ advanced: [profile.image as MediaTrackConstraintSet] });
  }
  const actual: CameraValues = track.getSettings();
  if (profile.resolution && `${actual.width}x${actual.height}` !== profile.resolution) {
    throw new Error('The camera did not accept this resolution.');
  }
  if (profile.frameRate && actual.frameRate !== undefined && Math.abs(actual.frameRate - profile.frameRate) > 0.1) {
    throw new Error('The camera did not accept this frame rate.');
  }
  for (const key of Object.keys(profile.image) as (keyof ImageSettings)[]) {
    const value = actual[key];
    const requested = profile.image[key];
    if (typeof value === 'number' && typeof requested === 'number' && Math.abs(value - requested) < 0.001) continue;
    if (value !== requested) throw new Error('The camera did not accept these image settings.');
  }
}
