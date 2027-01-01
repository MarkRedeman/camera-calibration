import { lazy, Suspense, useState } from 'react';
import { ArrowRight, Camera, ChevronDown, FlipHorizontal2, LockKeyhole, Printer, ScanLine } from 'lucide-react';
import { AppLogo } from '@/components/app/AppLogo';
import { Button } from '@/components/ui/primitives';
import { AgentLinkField } from './AgentLinkField';
import { StraightenSlider } from './StraightenSlider';

const MathExplainer = lazy(() => import('./MathExplainer'));

const STEPS = [
  { icon: Printer, title: 'Choose a sheet', body: 'Print a calibration sheet at actual size or enter the dimensions of one you have.' },
  { icon: Camera, title: 'Capture photos', body: 'Take 15–20 photos at different angles. Keep the camera and zoom the same.' },
  { icon: ScanLine, title: 'Calibrate', body: 'Measure lens distortion and check how closely the results match your photos.' },
  { icon: FlipHorizontal2, title: 'Compare', body: 'Check straight edges in a photo or live video before and after correction.' },
];

interface HomeProps {
  onEnter: () => void;
}

export function HomePage({ onEnter }: HomeProps) {
  const [exploring, setExploring] = useState(false);
  return (
    <div className="enter-view">
      <div className="flex items-center justify-between gap-3">
        <AppLogo />
        <span className="hidden items-center gap-2 text-sm text-ink-mute sm:flex">
          <LockKeyhole className="size-4" aria-hidden /> Your photos stay on this device
        </span>
      </div>
      <section className="grid items-center gap-8 py-10 sm:py-14 lg:grid-cols-[1fr_1.08fr] lg:gap-12 xl:gap-16 xl:py-20">
        <div>
          <h1 tabIndex={-1} className="text-[clamp(1.8rem,9.35vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.055em] outline-none lg:text-[clamp(3rem,5.15vw,4.5rem)]">
            Measure your lens.<br />
            <span className="text-accent">Correct distortion.</span>
          </h1>
          <p className="mt-5 max-w-[29rem] text-base leading-relaxed text-ink-mid sm:text-lg">
            Photograph a calibration sheet to measure how your lens bends straight lines. Correct photos and live video right in your browser.
          </p>
          <AgentLinkField />
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button size="lg" iconAfter={<ArrowRight className="size-4" aria-hidden />} onClick={onEnter} className="max-sm:w-full">
              Start camera calibration
            </Button>
          </div>
          <p className="mt-4 flex items-center justify-center gap-2 text-sm text-ink-mute sm:hidden">
            <LockKeyhole className="size-4" aria-hidden /> Your photos stay on this device
          </p>
        </div>
        <StraightenSlider />
      </section>
      <section aria-labelledby="how-it-works-heading" className="border-t border-line/60 py-9 sm:py-12">
        <h2 id="how-it-works-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">How it works</h2>
        <ol className="mt-7 grid gap-7 sm:grid-cols-2 lg:grid-cols-4 xl:gap-10">
          {STEPS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-4">
              <Icon className="mt-0.5 size-6 shrink-0 text-accent-bright" aria-hidden />
              <div>
                <h3 className="text-lg font-semibold leading-tight tracking-tight">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-mid">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <details className="group border-t border-line/60" onToggle={(event) => setExploring(event.currentTarget.open)}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-5 font-medium text-accent">
          How calibration works under the hood
          <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        {exploring && (
          <Suspense fallback={<p role="status" className="py-10 text-ink-mute">Preparing the camera model…</p>}>
            <MathExplainer />
          </Suspense>
        )}
      </details>
    </div>
  );
}
