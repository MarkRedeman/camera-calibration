import { useEffect, useRef, useState } from 'react';
import type { StepId } from '@/features/workspace';

const STEP_TITLES: Record<StepId, string> = {
  sheet: 'Calibration sheet',
  capture: 'Capture',
  calibrate: 'Calibrate',
  compare: 'Compare',
};

/** Navigation state for the welcome/workbench shell. */
export function useAppShell(step: StepId) {
  const [libraryOpen, setLibraryOpen] = useState(false);
  // Always start on the welcome page; a fresh session only enters the
  // workbench after the visitor clicks the hero CTA.
  const [showHome, setShowHome] = useState(true);
  const wasHome = useRef(true);

  const enterWorkbench = () => setShowHome(false);

  useEffect(() => {
    document.title = showHome
      ? 'Camera Calibration Lab · Browser-based camera calibration'
      : `${STEP_TITLES[step]} · Camera Calibration Lab`;
    window.scrollTo({ top: 0 });
    if (!showHome || !wasHome.current) document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
    wasHome.current = showHome;
  }, [step, showHome]);

  return {
    showHome,
    libraryOpen,
    enterWorkbench,
    goHome: () => setShowHome(true),
    openLibrary: () => setLibraryOpen(true),
    closeLibrary: () => setLibraryOpen(false),
  };
}
