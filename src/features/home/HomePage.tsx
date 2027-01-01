import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import { StraightenSlider } from './StraightenSlider';
import { MathExplainer } from './MathExplainer';

const STEPS = [
  {
    title: 'Print the target',
    body: 'Download a PDF checkerboard or ChArUco sheet with a 100 mm ruler, or 3D-print an STL plate.',
  },
  {
    title: 'Photograph it from every angle',
    body: 'Take 15–20 sharp photos while tilting the board and moving it into the corners of the frame. The app checks each photo as you go.',
  },
  {
    title: 'Solve and compare',
    body: 'Get focal length, lens distortion and camera poses, then drag the handle to see straight lines again.',
  },
];

export function HomePage({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="space-y-16 sm:space-y-24">
      <section className="grid items-center gap-10 py-2 sm:py-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12 xl:gap-16">
        <div className="max-w-2xl">
          <h1 className="text-balance text-[2.6rem] font-semibold uppercase leading-[0.96] tracking-[-0.02em] text-mist-100 sm:text-6xl xl:text-[3.8rem]">
            Measure your lens.
            <br />
            <span className="text-signal-300">Straighten</span> your world.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-mist-300 sm:text-[1.05rem]">
            Phone and webcam lenses bend straight lines and distort how scenes project. Photograph a printed checkerboard
            or ChArUco board from a few angles and this tool solves your camera&apos;s focal length, lens distortion and
            pose — then straightens photos and live video in your browser.
          </p>

          <div className="mt-8 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5">
            <Button size="lg" iconAfter={<ArrowRight className="size-4" aria-hidden />} onClick={onEnter} className="h-12 px-6">
              Open the workbench
            </Button>
            <span className="text-sm leading-6 text-mist-400">Try it with the built-in demo photos — no printout needed.</span>
          </div>

          <p className="mt-8 text-sm leading-6 text-mist-500">
            Everything runs locally in your browser. Photos stay on this device.
          </p>
        </div>

        <div className="mx-auto w-full max-w-2xl lg:mx-0 lg:max-w-none">
          <StraightenSlider />
        </div>
      </section>

      <section aria-labelledby="how-it-works-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="how-it-works-heading" className="text-2xl font-semibold tracking-[-0.02em] text-mist-100 sm:text-3xl">
            How it works
          </h2>
          <p className="text-sm text-mist-500">Three steps, about five minutes.</p>
        </div>
        <ol className="mt-7 grid gap-8 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="border-t border-signal-300/20 pt-4">
              <span className="num text-xs text-signal-300">{index + 1}</span>
              <h3 className="mt-2 text-lg font-semibold leading-tight tracking-[-0.01em] text-mist-100">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-mist-400">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <MathExplainer />
    </div>
  );
}
