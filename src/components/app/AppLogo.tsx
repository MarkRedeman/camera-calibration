import { Aperture } from 'lucide-react';

export function AppLogo() {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm font-semibold tracking-tight min-[375px]:text-base sm:gap-2.5 sm:text-lg">
      <Aperture className="size-6 shrink-0 text-accent-bright sm:size-7" aria-hidden />
      Camera Calibration Lab
    </span>
  );
}
