import { AlertTriangle, Check, Trash2 } from 'lucide-react';
import type { CapturedImage } from '@/domain/capture';
import type { TargetSpec } from '@/domain/target';
import { isCheckerboard } from '@/domain/target';
import type { CoverageCell } from './pose';
import { useObjectUrl } from '@/lib/useObjectUrl';
import { cn } from '@/lib/cn';
import { assessImageMetrics } from '@/lib/calibration/quality';
import { formatNumber } from '@/lib/images';

export function CornerOverlay({
  corners,
  width,
  height,
  grid,
  className,
}: {
  corners: readonly number[];
  width: number;
  height: number;
  /** Present for checkerboards: corners are a full row-major grid and get connecting lines. */
  grid?: { cols: number; rows: number };
  className?: string;
}) {
  const pointCount = corners.length / 2;
  if (pointCount === 0) return null;
  const hasGrid = !!grid && corners.length >= grid.cols * grid.rows * 2;
  const point = (col: number, row: number): [number, number] => {
    if (!grid) return [0, 0];
    const index = (row * grid.cols + col) * 2;
    return [corners[index] ?? 0, corners[index + 1] ?? 0];
  };
  const rowLines =
    hasGrid && grid
      ? Array.from({ length: grid.rows }, (_, row) =>
          Array.from({ length: grid.cols }, (_, col) => point(col, row).join(',')).join(' '),
        )
      : [];
  const colLines =
    hasGrid && grid
      ? Array.from({ length: grid.cols }, (_, col) =>
          Array.from({ length: grid.rows }, (_, row) => point(col, row).join(',')).join(' '),
        )
      : [];
  const dotRadius = Math.max(width, height) * 0.0055;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      className={cn('pointer-events-none absolute inset-0 h-full w-full', className)}
      aria-hidden
    >
      {hasGrid && (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {rowLines.map((points, index) => (
            <polyline key={`r-${index}`} points={points} stroke="rgba(0,0,0,0.55)" strokeWidth={Math.max(width, height) * 0.004} />
          ))}
          {colLines.map((points, index) => (
            <polyline key={`c-${index}`} points={points} stroke="rgba(0,0,0,0.55)" strokeWidth={Math.max(width, height) * 0.004} />
          ))}
          {rowLines.map((points, index) => (
            <polyline key={`rf-${index}`} points={points} stroke="#00c7fd" strokeWidth={Math.max(width, height) * 0.0017} />
          ))}
          {colLines.map((points, index) => (
            <polyline key={`cf-${index}`} points={points} stroke="#00c7fd" strokeWidth={Math.max(width, height) * 0.0017} />
          ))}
        </g>
      )}
      <g>
        {hasGrid && grid
          ? Array.from({ length: grid.cols * grid.rows }, (_, index) => {
              const col = index % grid.cols;
              const row = Math.floor(index / grid.cols);
              const [x, y] = point(col, row);
              const isCorner = (col === 0 || col === grid.cols - 1) && (row === 0 || row === grid.rows - 1);
              return (
                <circle
                  key={index}
                  cx={x}
                  cy={y}
                  r={isCorner ? dotRadius * 1.65 : dotRadius}
                  fill={isCorner ? '#ffc857' : '#f2f6f7'}
                  stroke="rgba(0,0,0,0.7)"
                  strokeWidth={dotRadius * 0.55}
                />
              );
            })
          : Array.from({ length: pointCount }, (_, index) => {
              const x = corners[index * 2] ?? 0;
              const y = corners[index * 2 + 1] ?? 0;
              return (
                <g key={index}>
                  <circle cx={x} cy={y} r={dotRadius * 1.75} fill="rgba(0,0,0,0.65)" />
                  <circle cx={x} cy={y} r={dotRadius * 1.25} fill="#00c7fd" stroke="#f2f6f7" strokeWidth={dotRadius * 0.4} />
                </g>
              );
            })}
      </g>
    </svg>
  );
}

export function CoverageGrid({ cells, compact = false }: { cells: CoverageCell[]; compact?: boolean }) {
  return (
    <div className={cn('grid shrink-0 grid-cols-3 gap-1.5', compact ? 'w-[4.75rem]' : 'w-[7.5rem]')}>
      {cells.map((cell) => (
        <div
          key={`${cell.col}-${cell.row}`}
          className={cn(
            'flex aspect-square items-center justify-center rounded-[3px] border text-center transition-colors',
            compact ? 'text-[0.68rem]' : 'text-sm',
            cell.count > 0
              ? 'border-signal-400/40 bg-signal-950/60 text-signal-300'
              : 'border-signal-300/15 bg-ink-950/35 text-mist-500',
          )}
          title={`${cell.count} view${cell.count === 1 ? '' : 's'} centred in this region`}
        >
          {cell.count > 0 ? <span className="num font-semibold">{cell.count}</span> : <span className="size-1 rounded-full bg-mist-500/60" />}
        </div>
      ))}
    </div>
  );
}

export function Thumbnail({
  image,
  index,
  active,
  onSelect,
  onRemove,
  excluded = false,
}: {
  image: CapturedImage;
  index: number;
  active: boolean;
  onSelect: () => void;
  onRemove: () => void;
  excluded?: boolean;
}) {
  const url = useObjectUrl(image.blob);
  return (
    <div
      className={cn(
        'group relative w-36 shrink-0 overflow-hidden rounded-md border bg-ink-950/50 transition-colors sm:w-40',
        active ? 'border-signal-400/70 ring-2 ring-signal-400/20' : 'border-signal-300/15 hover:border-signal-300/35',
        excluded && 'opacity-45',
      )}
    >
      <button type="button" onClick={onSelect} className="block w-full text-left" aria-label={`Review ${image.name}`}>
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-black">
          {url && <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />}
          <div className="absolute left-1.5 top-1.5 rounded-md bg-ink-950/75 px-1.5 py-0.5 font-mono text-[0.62rem] text-mist-200">
            {String(index + 1).padStart(2, '0')}
          </div>
          {image.detection.metrics && assessImageMetrics(image.detection.metrics).length > 0 && (
            <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-amber-glow text-ink-950" title="Quality warning">
              <AlertTriangle className="size-3" aria-hidden />
            </span>
          )}
        </div>
        <div className="px-2.5 py-2">
          <p className="truncate text-[0.72rem] font-medium text-mist-200">{image.name}</p>
          <p className="num mt-0.5 text-[0.62rem] text-mist-500">
            {image.width}×{image.height}
            {image.detection.metrics ? ` · sharpness ${formatNumber(image.detection.metrics.sharpness, 0)}` : ''}
          </p>
        </div>
      </button>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
        aria-label={`Remove ${image.name}`}
        className="absolute right-1.5 bottom-1.5 grid size-7 place-items-center rounded-lg bg-ink-950/75 text-mist-300 opacity-0 transition-all hover:bg-danger-950 hover:text-danger-400 focus-visible:opacity-100 group-hover:opacity-100"
      >
        <Trash2 className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

export function QualityNotes({ image }: { image: CapturedImage }) {
  const notes = assessImageMetrics(image.detection.metrics);
  if (notes.length === 0) {
    return (
      <p className="inline-flex items-center gap-1.5 text-xs text-signal-300">
        <Check className="size-3.5" aria-hidden /> Image quality looks good
      </p>
    );
  }
  return (
    <div className="space-y-1">
      {notes.map((note) => (
        <p key={note} className="flex items-start gap-1.5 text-xs leading-5 text-amber-glow">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {note}
        </p>
      ))}
    </div>
  );
}

export function ReviewStage({ image, target }: { image: CapturedImage; target: TargetSpec }) {
  const url = useObjectUrl(image.blob);
  const aspect = image.width / image.height;
  return (
    <div className="flex w-full items-center justify-center p-3 sm:p-5">
      <div
        className="relative overflow-hidden rounded-md bg-black shadow-[0_20px_50px_-25px_rgba(0,0,0,0.9)]"
        style={{ width: `min(100%, calc(58vh * ${aspect}))`, aspectRatio: `${aspect}` }}
      >
        {url && <img src={url} alt={image.name} className="absolute inset-0 h-full w-full object-contain" draggable={false} />}
        <CornerOverlay
          corners={image.detection.corners}
          width={image.workingWidth}
          height={image.workingHeight}
          grid={isCheckerboard(target) ? { cols: target.innerCols, rows: target.innerRows } : undefined}
        />
      </div>
    </div>
  );
}
