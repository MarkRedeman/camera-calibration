import { ArrowRight, Camera, Cpu, FlipHorizontal2, Printer, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import { StraightenSlider } from './StraightenSlider';

const STEPS = [
  {
    title: 'Print the target',
    body: 'Download a PDF checkerboard or ChArUco sheet with a 100 mm ruler, or 3D-print an STL plate.',
    icon: Printer,
  },
  {
    title: 'Photograph it from every angle',
    body: 'Take 15–20 photos. The app checks corners, sharpness and frame coverage while you shoot.',
    icon: Camera,
  },
  {
    title: 'Solve and compare',
    body: 'Get focal length, lens distortion and camera poses, then drag the handle to see straight lines again.',
    icon: FlipHorizontal2,
  },
];

const TRUST_POINTS = [
  { label: 'Private by design', icon: ShieldCheck },
  { label: 'OpenCV 4.13 · WASM', icon: Cpu },
  { label: 'PDF + STL targets', icon: Printer },
];

export function HomePage({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="space-y-12 sm:space-y-16">
      <section className="grid items-center gap-8 py-2 sm:py-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12 xl:gap-16">
        <div className="max-w-2xl">
          <p className="eyebrow">Browser-based camera calibration</p>
          <h1 className="mt-4 text-balance text-[2.55rem] font-semibold uppercase leading-[0.96] tracking-[-0.02em] text-mist-100 sm:text-6xl xl:text-[4.2rem]">
            Measure your lens.
            <br />
            <span className="text-signal-300">Straighten</span> your world.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-mist-300 sm:text-[1.05rem]">
            Calibrate any webcam or phone camera with a printed checkerboard or ChArUco target. Solve focal length, lens distortion and
            camera pose in seconds — entirely in your browser with OpenCV WebAssembly.
          </p>

          <div className="mt-8 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5">
            <Button size="lg" iconAfter={<ArrowRight className="size-4" aria-hidden />} onClick={onEnter} className="h-12 px-6">
              Open the workbench
            </Button>
            <span className="text-sm leading-6 text-mist-400">Try it with the built-in demo set — no printout needed.</span>
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2.5 font-mono text-[0.62rem] uppercase tracking-[0.12em] text-mist-400">
            {TRUST_POINTS.map((point) => {
              const Icon = point.icon;
              return (
                <li key={point.label} className="inline-flex items-center gap-2">
                  <Icon className="size-3.5 text-signal-400" aria-hidden />
                  {point.label}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mx-auto w-full max-w-xl lg:mx-0 lg:max-w-none">
          <StraightenSlider />
        </div>
      </section>

      <section aria-labelledby="how-it-works-heading">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-signal-300/15 pb-3">
          <p id="how-it-works-heading" className="eyebrow">
            How it works
          </p>
          <p className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-mist-500">Three steps · about five minutes</p>
        </div>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <li key={step.title} className="panel p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="num text-[0.68rem] font-medium tracking-[0.14em] text-signal-300">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <Icon className="size-5 text-signal-300" aria-hidden />
                </div>
                <h2 className="mt-4 text-base font-semibold uppercase leading-tight tracking-[0.01em] text-mist-100">
                  {step.title}
                </h2>
                <p className="mt-2 text-sm leading-6 text-mist-400">{step.body}</p>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
