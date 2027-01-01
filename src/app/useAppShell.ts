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
  const [targetDialogOpen, setTargetDialogOpen] = useState(false);
  // Always start on the welcome page; a fresh session only enters the
  // workbench after the visitor clicks the hero CTA.
  const [showHome, setShowHome] = useState(true);

  const enterWorkbench = () => setShowHome(false);

  useEffect(() => {
    document.title = showHome
      ? 'Camera Calibration Lab · Browser-based camera calibration'
      : `${STEP_TITLES[step]} · Camera Calibration Lab`;
    window.scrollTo({ top: 0 });
  }, [step, showHome]);

  return {
    showHome,
    libraryOpen,
    targetDialogOpen,
    enterWorkbench,
    openTargetDialog: () => setTargetDialogOpen(true),
    closeTargetDialog: () => setTargetDialogOpen(false),
    openLibrary: () => setLibraryOpen(true),
    closeLibrary: () => setLibraryOpen(false),
  };
}
