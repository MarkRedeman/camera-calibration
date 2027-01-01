import { useEffect, useState } from 'react';
import { RevealHandle } from '@/components/ui/RevealHandle';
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
  const [touched, setTouched] = useState(false);
  // Demonstrate the reveal once, yielding immediately to the first interaction.
  useEffect(() => {
    if (touched || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame: number;
    const start = performance.now();
    const sweep = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start - 420) / 1550));
      setSplit(Math.round(46 - 38 * Math.sin(Math.PI * t) ** 2));
      if (t < 1) frame = requestAnimationFrame(sweep);
    };
    frame = requestAnimationFrame(sweep);
    return () => cancelAnimationFrame(frame);
  }, [touched]);
  return (
    <figure className="mx-auto w-full max-w-2xl space-y-3">
      <Panel padded={false} className="overflow-hidden">
        <div className="group relative aspect-[4/3] w-full select-none overflow-hidden border-t border-line/60 bg-paper outline-none focus-within:ring-2 focus-within:ring-accent-bright focus-within:ring-inset">
          <img
            src={DEMO_IMAGES.distorted}
            alt="A tilted checkerboard calibration sheet over a blue test chart with bowed grid lines"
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

          <RevealHandle split={split} onChange={setSplit} onInteract={() => setTouched(true)} label="Compare the original and undistorted demo scene" />
        </div>
      </Panel>
      <figcaption className="text-center text-sm text-ink-mute">
        Drag or use the arrow keys to compare.
      </figcaption>
    </figure>
  );
}
