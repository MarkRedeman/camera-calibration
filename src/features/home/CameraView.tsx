import { memo, useRef, type KeyboardEvent } from 'react';
import { ScanLine } from 'lucide-react';
import { isCheckerboardCellDark } from '@/features/targets/target';
import { columns, rows, frame, projectedOutline, square, type CameraModel, type ProjectedCorner } from './projection';

const ProjectedSheet = memo(function ProjectedSheet({ model }: { model: CameraModel }) {
  return (
    <g>
      <polygon points={projectedOutline(model, -0.35, -0.35, columns + 0.7, rows + 0.7)} className="fill-ink" />
      {Array.from({ length: rows * columns }, (_, i) => {
        const col = i % columns;
        const row = Math.floor(i / columns);
        return isCheckerboardCellDark(col, row) && <polygon key={i} points={projectedOutline(model, col, row, 1, 1)} className="fill-paper" />;
      })}
    </g>
  );
});

export const CameraView = memo(function CameraView({ model, corners, selected, onSelect }: {
  model: CameraModel;
  corners: ProjectedCorner[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const chosen = corners[selected]!;
  const navigate = (event: KeyboardEvent, index: number) => {
    const stride = columns - 1;
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -stride, ArrowDown: stride };
    const offset = offsets[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    const next = (index + offset + corners.length) % corners.length;
    onSelect(next);
    buttons.current[next]?.focus({ preventScroll: true });
  };
  return (
    <div className="flex min-w-0 flex-col justify-center gap-3 border-t border-line/70 p-4 sm:p-5 lg:border-l lg:border-t-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-medium"><ScanLine className="size-4 text-accent" aria-hidden />Camera view</h3>
        <span className="num text-xs text-ink-mute">{frame.width} × {frame.height} px</span>
      </div>
      <div role="group" aria-label="Choose a checkerboard corner" className="preview-well relative mx-auto aspect-[4/3] w-full max-w-[28rem] overflow-hidden rounded-lg border border-line/70">
        <svg viewBox={`0 0 ${frame.width} ${frame.height}`} className="absolute inset-0 size-full" aria-hidden>
          <ProjectedSheet model={model} />
          <path d={`M0 ${chosen.v} H${chosen.u} V0`} stroke="currentColor" className="text-warn" strokeWidth="2.5" strokeDasharray="7 5" fill="none" />
        </svg>
        {corners.map((point, index) => (
          <button key={index} type="button" aria-pressed={selected === index} tabIndex={selected === index ? 0 : -1}
            ref={(button) => { buttons.current[index] = button; }}
            aria-label={`Corner ${point.col}, ${point.row}`}
            className="group/corner absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full !min-h-0 cursor-crosshair focus-visible:z-10"
            style={{ left: `${point.u / frame.width * 100}%`, top: `${point.v / frame.height * 100}%`, width: `${Math.min(8, 100 * model.focal * square / point.Z / frame.width)}%`, aspectRatio: 1 }}
            onClick={() => onSelect(index)} onKeyDown={(event) => navigate(event, index)}>
            <span className={`pointer-events-none rounded-full border border-paper transition-transform group-hover/corner:scale-125 ${selected === index ? 'size-3 bg-warn ring-2 ring-warn ring-offset-2 ring-offset-paper' : 'size-1.5 bg-accent-bright'}`} />
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
        <span className="text-ink-mid">Select a corner</span>
        <output className="num text-warn">({chosen.u.toFixed(1)}, {chosen.v.toFixed(1)}) px</output>
      </div>
    </div>
  );
});
