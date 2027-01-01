import { useEffect, useState } from 'react';
import type { StepId } from '@/features/workspace';

const STEP_TITLES: Record<StepId, string> = {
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
  const [focusHomeTarget, setFocusHomeTarget] = useState(false);

  const enterWorkbench = () => {
    setFocusHomeTarget(false);
    setShowHome(false);
  };

  const openTargetPlanner = () => {
    setFocusHomeTarget(true);
    setShowHome(true);
  };

  useEffect(() => {
    document.title = showHome
      ? 'Camera Calibration Lab · Browser-based camera calibration'
      : `${STEP_TITLES[step]} · Camera Calibration Lab`;
    if (showHome && focusHomeTarget) {
      const frame = requestAnimationFrame(() => {
        document.getElementById('target-planner')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return () => cancelAnimationFrame(frame);
    }
    window.scrollTo({ top: 0 });
  }, [step, showHome, focusHomeTarget]);

  return {
    showHome,
    libraryOpen,
    enterWorkbench,
    openTargetPlanner,
    openLibrary: () => setLibraryOpen(true),
    closeLibrary: () => setLibraryOpen(false),
  };
}
