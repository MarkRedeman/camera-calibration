import { useState } from 'react';
import { ChevronLeft, ChevronRight, Grid2X2, Scan } from 'lucide-react';
import { Button, Panel } from '@/components/ui/primitives';
import type { CapturedImage } from '@/features/capture/capture';
import type { TargetSpec } from '@/features/targets/target';
import { isCheckerboard } from '@/features/targets/target';
import { useObjectUrl } from '@/lib/useObjectUrl';

function DetectedPoints({ image, spec, selected }: { image: CapturedImage; spec: TargetSpec; selected: boolean }) {
  const corners = image.detection.corners;
  const point = (i: number) => `${corners[i * 2]},${corners[i * 2 + 1]}`;
  const r = Math.max(image.workingWidth, image.workingHeight) / 270;
  return (
    <svg viewBox={`0 0 ${image.workingWidth} ${image.workingHeight}`} preserveAspectRatio="none" className="absolute inset-0 size-full text-accent-bright" aria-hidden>
      {isCheckerboard(spec) && (
        <polygon points={[0, spec.innerCols - 1, spec.innerCols * spec.innerRows - 1, spec.innerCols * (spec.innerRows - 1)].map(point).join(' ')}
          fill="currentColor" fillOpacity="0.045" stroke="currentColor" strokeOpacity={selected ? 1 : 0.45} strokeWidth={r / 2} />
      )}
      {Array.from({ length: image.detection.cornerCount }, (_, i) => (
        <circle key={i} cx={corners[2 * i]} cy={corners[2 * i + 1]} r={selected ? r * 1.6 : r}
          fill="currentColor" stroke={selected ? 'var(--color-paper)' : 'none'} strokeWidth={r / 2} />
      ))}
    </svg>
  );
}

function PhotoTile({ image, index, excluded, onSelect }: {
  image: CapturedImage;
  index: number;
  excluded: boolean;
  onSelect: () => void;
}) {
  const url = useObjectUrl(image.blob);
  return (
    <button type="button" onClick={onSelect} aria-label={`Inspect ${image.name}${excluded ? ', excluded' : ''}`}
      className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-line bg-paper transition-colors hover:border-accent">
      {url && <img src={url} alt={image.name} loading="lazy" className="size-full object-contain transition-transform group-hover:scale-105" />}
      <span className="absolute bottom-1 left-1 rounded bg-paper/85 px-1.5 py-0.5 text-xs text-ink-soft">
        {excluded ? 'Excluded' : String(index + 1).padStart(2, '0')}
      </span>
    </button>
  );
}

export function CornerMap({ images, included, spec, solving }: {
  images: CapturedImage[];
  included: CapturedImage[];
  spec: TargetSpec;
  solving: boolean;
}) {
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [coverage, setCoverage] = useState(false);
  const index = images.findIndex((image) => image.id === photoId);
  const selected = images[index];
  const frame = selected ?? included[0];
  const grid = !selected && !coverage;
  const url = useObjectUrl(selected?.blob);
  const move = (direction: number) => {
    setCoverage(false);
    const next = index < 0 ? (direction > 0 ? 0 : images.length - 1) : (index + direction + images.length) % images.length;
    setPhotoId(images[next]?.id ?? null);
  };
  return (
    <Panel className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold sm:text-lg">Calibration photos</h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={grid ? 'primary' : 'secondary'} aria-pressed={grid} onClick={() => { setPhotoId(null); setCoverage(false); }} icon={<Grid2X2 className="size-4" aria-hidden />}>All photos</Button>
          <Button size="sm" variant={coverage ? 'primary' : 'secondary'} aria-pressed={coverage} onClick={() => { setPhotoId(null); setCoverage(true); }} icon={<Scan className="size-4" aria-hidden />}>Coverage</Button>
        </div>
      </div>
      {grid ? (
        <div role="group" aria-label="All calibration photos" className="grid grid-cols-3 content-start gap-2 sm:grid-cols-5 xl:grid-cols-6">
          {images.map((image, i) => <PhotoTile key={image.id} image={image} index={i} excluded={!included.includes(image)} onSelect={() => setPhotoId(image.id)} />)}
        </div>
      ) : <div className="preview-well flex min-h-44 flex-1 items-center justify-center overflow-hidden rounded-xl border border-line/60">
        {frame ? (
          <div className="relative overflow-hidden bg-paper/50 ring-1 ring-accent/30" style={{ aspectRatio: frame.workingWidth / frame.workingHeight, width: `min(100%, ${320 * frame.workingWidth / frame.workingHeight}px)` }}>
            {selected && url && <img className="absolute inset-0 size-full object-fill" src={url} alt={selected.name} />}
            {(selected ? [selected] : included).map((image) => <DetectedPoints key={image.id} image={image} spec={spec} selected={!!selected} />)}
            {solving && <div className="scan-line absolute inset-x-0 h-0.5 bg-accent" />}
          </div>
        ) : <p className="text-sm text-ink-mid">No photos included</p>}
      </div>}
      <div className="mt-auto flex items-center justify-between gap-2">
        <Button variant="secondary" aria-label="Previous photo" onClick={() => move(-1)} className="px-3"><ChevronLeft className="size-4" /></Button>
        <p className="truncate text-center text-sm text-ink-soft" role="status">{selected ? `${index + 1} / ${images.length} · ${selected.name}` : coverage ? `Corners from ${included.length} photos` : `${images.length} photos`}</p>
        <Button variant="secondary" aria-label="Next photo" onClick={() => move(1)} className="px-3"><ChevronRight className="size-4" /></Button>
      </div>
      <p className="text-sm leading-5 text-ink-mute">{grid ? 'Select a photo to inspect its corners, or choose Coverage to see where they fall across the frame.' : coverage ? 'Each dot marks a detected corner. Aim for dots near all four edges.' : 'Check that each dot sits on a corner of the printed pattern.'}</p>
    </Panel>
  );
}
