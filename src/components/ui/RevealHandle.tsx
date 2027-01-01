import { ChevronsLeftRight } from 'lucide-react';

export function RevealHandle({ split, onChange, label, onInteract, zoomed }: {
  split: number;
  onChange: (split: number) => void;
  label: string;
  onInteract?: () => void;
  zoomed?: boolean;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] focus-within:ring-2 focus-within:ring-accent-bright focus-within:ring-inset">
      <input type="range" min={0} max={100} step={1} value={split}
        onFocus={onInteract} onPointerDown={onInteract}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label={label} aria-valuetext={`${split}% original, ${100 - split}% undistorted`}
        className={`peer pointer-events-auto absolute inset-x-0 w-full cursor-ew-resize appearance-none opacity-0 ${zoomed ? 'top-1/2 h-12 -translate-y-1/2' : 'inset-y-0 h-full'}`} />
      <div className="absolute inset-y-0 w-0.5 bg-ink shadow-md peer-hover:[&>span]:scale-110 peer-active:[&>span]:scale-95" style={{ left: `${split}%` }} aria-hidden>
        <span className="absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ink text-paper shadow-lg transition-transform">
          <ChevronsLeftRight className="size-5" />
        </span>
      </div>
      <div aria-hidden className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-paper/85 to-transparent px-4 pb-3 pt-10 text-xs font-medium">
        <span className="rounded-full border border-line/60 bg-surface/90 px-3 py-1.5 text-ink">Original</span>
        <span className="rounded-full border border-accent-bright/45 bg-surface/90 px-3 py-1.5 text-accent">Undistorted</span>
      </div>
    </div>
  );
}
