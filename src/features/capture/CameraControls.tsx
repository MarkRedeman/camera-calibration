import { useState } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Alert, Button, StatusDot } from '@/components/ui/primitives';
import { Dialog } from '@/components/ui/dialog';
import { SelectField, Slider } from '@/components/ui/forms';
import type { CameraController, CameraSnapshot } from '@/lib/camera/CameraController';
import { adjustments, automatic, cameraOptions, type CameraProfile } from '@/lib/camera/settings';
import { errorMessage } from '@/lib/errors';
import { formatCompactNumber } from '@/lib/format';

function SettingsDialog({ controller, track, onClose }: {
  controller: CameraController;
  track: MediaStreamTrack;
  onClose: () => void;
}) {
  const [{ caps, current, resolutions, rates }] = useState(() => cameraOptions(track));
  const [draft, setDraft] = useState<CameraProfile>(controller.getSnapshot().profile ?? automatic);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await controller.configure(draft);
      onClose();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not change camera settings.'));
    } finally {
      setBusy(false);
    }
  };
  const modeControls = (['focusMode', 'exposureMode'] as const).map((key) => {
    const modes: string[] | undefined = caps[key]?.filter((mode) => mode === 'manual' || mode === 'continuous');
    const value = draft.image[key] ?? current[key];
    if (!value || !modes?.includes(value) || modes.length < 2) return null;
    return (
      <SelectField key={key} label={key === 'focusMode' ? 'Focus' : 'Exposure'} value={value}
        onValueChange={(mode) => {
          const image = { ...draft.image, [key]: mode };
          if (mode !== 'manual') delete image[key === 'focusMode' ? 'focusDistance' : 'exposureTime'];
          if (key === 'exposureMode' && mode === 'manual') delete image.exposureCompensation;
          setDraft({ ...draft, image });
        }}>
        {modes.map((mode) => <option key={mode} value={mode}>{mode === 'continuous' ? 'Automatic' : 'Manual'}</option>)}
      </SelectField>
    );
  });
  return (
    <Dialog open title="Camera settings" onClose={() => { if (!busy) onClose(); }}
      description="Choose settings before your first photo. Keep the same camera, zoom and focus throughout calibration."
      footer={<>
        <Button variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button loading={busy} onClick={() => void save()}>Apply settings</Button>
      </>}>
      <fieldset disabled={busy} className="grid min-w-0 gap-5 sm:grid-cols-2">
        <SelectField label="Resolution" value={draft.resolution} onValueChange={(resolution) => setDraft({ ...draft, resolution })}>
          <option value="">Auto · full still</option>
          {resolutions.map((size) => <option key={size} value={size}>{size.replace('x', ' × ')}</option>)}
        </SelectField>
        <SelectField label="Frame rate" value={draft.frameRate} onValueChange={(value) => setDraft({ ...draft, frameRate: Number(value) })}>
          <option value={0}>Auto</option>
          {rates.map((rate) => <option key={rate} value={rate}>{formatCompactNumber(rate, 2)} fps</option>)}
        </SelectField>
        <p className="-mt-2 text-sm leading-5 text-ink-mute sm:col-span-2">
          {draft.resolution ? 'Photos will use the selected video resolution.' : 'Auto takes a full-resolution still when available. The preview may be smaller.'}
        </p>
        {modeControls}
        {(Object.keys(adjustments) as (keyof typeof adjustments)[]).map((key) => {
          const range = caps[key];
          const value = draft.image[key] ?? current[key];
          if (!range || range.max <= range.min || typeof value !== 'number') return null;
          if (key === 'focusDistance' && (draft.image.focusMode ?? current.focusMode) !== 'manual') return null;
          const manual = (draft.image.exposureMode ?? current.exposureMode) === 'manual';
          if ((key === 'exposureTime' && !manual) || (key === 'exposureCompensation' && manual)) return null;
          return <Slider key={key} label={adjustments[key]} min={range.min} max={range.max} step={range.step || 0.01}
            value={value} format={(n) => `${formatCompactNumber(n, 3)}${key === 'zoom' ? '×' : ''}`}
            onChange={(n) => setDraft({ ...draft, image: { ...draft.image, [key]: n } })} />;
        })}
        <p className="text-xs leading-5 text-ink-faint sm:col-span-2">Available controls depend on the camera and browser. Settings stay with this camera until you reload the page.</p>
      </fieldset>
      {error && <div className="mt-4"><Alert tone="warning">{error}</Alert></div>}
    </Dialog>
  );
}

export function CameraControls({ controller, snapshot, onSwitch, onReconnect, disabled }: {
  controller: CameraController;
  snapshot: CameraSnapshot;
  onSwitch: (id: string) => void;
  onReconnect: () => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const track = controller.getStream()?.getVideoTracks()[0];
  const { devices, activeDeviceId } = snapshot;
  const settings = track?.getSettings();
  return (
    <>
      <div className="flex min-w-0 flex-1 items-center gap-2 @max-[46rem]:basis-full">
        <StatusDot tone="signal" pulse />
        {devices.length > 1 ? (
          <div className="min-w-0 flex-1">
            <SelectField aria-label="Choose camera" value={activeDeviceId ?? ''} disabled={disabled}
              onValueChange={onSwitch} className="h-11 truncate text-base @min-[46rem]:h-9 @min-[46rem]:text-sm">
              {devices.map((device) => <option key={device.deviceId} value={device.deviceId}>{device.label}</option>)}
            </SelectField>
          </div>
        ) : <span className="min-w-0 truncate text-sm font-medium">{devices[0]?.label || track?.label || 'Camera'}</span>}
        {track && typeof track.applyConstraints === 'function' && (
          <Button variant="secondary" size="sm" disabled={disabled} aria-label="Camera settings"
            className="shrink-0 @max-[46rem]:h-11" onClick={() => setOpen(true)}
            icon={<SlidersHorizontal className="size-4" aria-hidden />}>Settings</Button>
        )}
      </div>
      {settings?.width && settings.height && (
        <span className="num flex flex-wrap items-center gap-x-1 text-xs text-ink-mute @max-[46rem]:mr-auto @max-[24rem]:flex-col @max-[24rem]:items-start">
          <span>{settings.width} × {settings.height}</span>{' '}
          {settings.frameRate ? <><span aria-hidden className="@max-[24rem]:hidden">·</span>{' '}<span>{formatCompactNumber(settings.frameRate, 1)} fps</span></> : null}
        </span>
      )}
      <Button variant="ghost" size="sm" disabled={disabled} className="w-11 px-2 @max-[46rem]:h-11" onClick={onReconnect} aria-label="Reconnect camera" title="Reconnect camera"><RotateCcw className="size-4" aria-hidden /></Button>
      {open && track && <SettingsDialog controller={controller} track={track} onClose={() => setOpen(false)} />}
    </>
  );
}
