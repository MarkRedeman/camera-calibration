import { useState } from 'react';
import { ChevronsLeftRight } from 'lucide-react';
import { Panel } from '@/components/ui/primitives';

const DEMO_IMAGES = {
  distorted: new URL('demo/test-scene.jpg', document.baseURI).href,
  undistorted: new URL('demo/test-scene-undistorted.jpg', document.baseURI).href,
};

/**
 * Before/after reveal used on the landing page. A transparent native range
 * input covers the image, so pointer dragging, touch and arrow-key control all
 * work without custom drag math; the visible divider follows the value.
 */
export function StraightenSlider() {
  const [split, setSplit] = useState(46);
  return (
    <figure className="space-y-3">
      <Panel padded={false} className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-ink-mute sm:px-5">
          <span className="font-semibold text-ink">Before and after</span>
          <span>Drag the handle</span>
        </div>

        <div className="group relative aspect-[4/3] w-full select-none overflow-hidden border-t border-line/60 bg-paper outline-none focus-within:ring-2 focus-within:ring-accent-bright focus-within:ring-inset">
          <img
            src={DEMO_IMAGES.distorted}
            alt="Distorted camera frame of a grid with bowed lines"
            className="absolute inset-0 h-full w-full object-cover"
            draggable={false}
          />
          <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 0 0 ${split}%)` }}>
            <img
              src={DEMO_IMAGES.undistorted}
              alt=""
              aria-hidden
              className="absolute inset-0 h-full w-full object-cover"
              draggable={false}
            />
          </div>

          <div
            className="pointer-events-none absolute inset-y-0 z-10 w-px bg-accent-bright shadow-[0_0_18px_rgba(0,199,253,0.65)]"
            style={{ left: `${split}%` }}
            aria-hidden
          >
            <span className="absolute left-1/2 top-1/2 grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-accent-bright bg-surface/85 text-accent shadow-[0_0_22px_-6px_rgba(0,199,253,0.7)] transition-transform group-hover:scale-110">
              <ChevronsLeftRight className="size-4" aria-hidden />
            </span>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-3 bg-gradient-to-t from-paper/90 via-paper/40 to-transparent px-4 pb-3 pt-12 text-xs font-medium">
            <span className="rounded-full border border-line/60 bg-surface/75 px-3 py-1.5 text-ink-mid backdrop-blur-sm">Original</span>
            <span className="rounded-full border border-accent-bright/45 bg-surface/75 px-3 py-1.5 text-accent backdrop-blur-sm">Undistorted</span>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={split}
            onChange={(event) => setSplit(Number(event.target.value))}
            aria-label="Compare the original and undistorted demo scene"
            aria-valuetext={`${split}% original, ${100 - split}% undistorted`}
            className="absolute inset-0 z-20 h-full w-full cursor-ew-resize appearance-none bg-transparent opacity-0"
          />
        </div>
      </Panel>
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs leading-5 text-ink-faint">
        <span>Same frame, same camera. The right side is corrected with the solved lens model.</span>
        <span>Drag or use the arrow keys</span>
      </figcaption>
    </figure>
  );
}
