import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Slider } from '@/components/ui/forms';
import { Button, Panel } from '@/components/ui/primitives';
import { useOrbitView } from '@/lib/useOrbitView';
import { ProjectionScene } from './ProjectionScene';
import { CameraView } from './CameraView';
import { ProjectionMath } from './ProjectionMath';
import { columns, initialModel, innerCorners } from './projection';

const startingCorner = columns - 2;

export default function MathExplainer() {
  const [model, setModel] = useState(initialModel);
  const [selected, setSelected] = useState(startingCorner);
  const view = useOrbitView(0.36, 0.78);
  const section = useRef<HTMLElement>(null);
  const corners = useMemo(() => innerCorners(model), [model]);
  const corner = corners[selected]!;
  useEffect(() => {
    const heading = section.current?.previousElementSibling;
    if (heading && heading.getBoundingClientRect().top > window.innerHeight / 3) {
      heading.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  }, []);
  return (
    <section ref={section} aria-labelledby="math-heading" className="min-w-0 space-y-6 pt-5 sm:pt-9">
      <div className="max-w-3xl">
        <h2 id="math-heading" className="text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">From a corner to a pixel</h2>
        <p className="mt-3 leading-7 text-ink-mid">
          Pick a corner on the checkerboard. Tilt the sheet or change the focal length and watch the yellow point move in the simulated photo.
        </p>
      </div>
      <Panel padded={false} className="overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.7fr)_minmax(21rem,1fr)]">
          <ProjectionScene model={model} corner={corner} onSelect={setSelected} view={view} />
          <CameraView model={model} corners={corners} selected={selected} onSelect={setSelected} />
        </div>
        <div className="grid grid-cols-2 items-center gap-x-5 gap-y-4 border-t border-line/70 bg-paper/50 px-4 py-5 sm:px-6 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] lg:gap-8 [&_label]:whitespace-nowrap max-sm:[&_.num]:text-[0.72rem] max-sm:[&_.items-baseline]:flex-wrap max-sm:[&_.items-baseline]:gap-x-1">
          <Slider label="Sheet tilt" min={-35} max={35} step={1} value={model.tilt} format={(v) => `${v}°`} onChange={(tilt) => setModel({ ...model, tilt })} />
          <Slider label="Distance" min={220} max={380} step={5} value={model.distance} format={(v) => `${v} mm`} onChange={(distance) => setModel({ ...model, distance })} />
          <Slider label="Focal length" min={360} max={580} step={5} value={model.focal} format={(v) => `${v} px`} onChange={(focal) => setModel({ ...model, focal })} />
          <Slider label="Distortion" min={-0.65} max={0.45} step={0.01} value={model.distortion} onChange={(distortion) => setModel({ ...model, distortion })} />
          <Button variant="secondary" className="max-lg:col-span-2" icon={<RotateCcw className="size-4" aria-hidden />}
            onClick={() => { setModel(initialModel); setSelected(startingCorner); view.resetView(); }}>Reset example</Button>
        </div>
      </Panel>
      <ProjectionMath model={model} corner={corner} />
    </section>
  );
}
