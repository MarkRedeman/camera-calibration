import { useEffect, useState } from 'react';
import { Aperture } from 'lucide-react';
import { useWorkspace } from '@/app/WorkspaceContext';
import { useVisionEngine } from '@/lib/opencv/useVisionEngine';
import { cn } from '@/lib/cn';
import { StepNav } from '@/components/app/StepNav';
import { CapturePage } from '@/features/capture/CapturePage';
import { CalibratePage } from '@/features/calibrate/CalibratePage';
import { ComparePage } from '@/features/compare/ComparePage';
import { LibraryDialog } from '@/features/library/LibraryDialog';
import { HomePage } from '@/features/home/HomePage';
import { Alert, Button } from '@/components/ui/primitives';

const STEP_TITLES: Record<string, string> = {
  capture: 'Capture',
  calibrate: 'Calibrate',
  compare: 'Compare',
};

export function App() {
  const { workspace, hydrated, storageWarning, dismissStorageWarning } = useWorkspace();
  // Warm the shared OpenCV worker as soon as the app is open, without adding
  // engine chrome to the interface.
  useVisionEngine();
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
      : `${STEP_TITLES[workspace.step] ?? 'Calibrate'} · Camera Calibration Lab`;
    if (showHome && focusHomeTarget) {
      const frame = requestAnimationFrame(() => {
        document.getElementById('target-planner')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return () => cancelAnimationFrame(frame);
    }
    window.scrollTo({ top: 0 });
  }, [workspace.step, showHome, focusHomeTarget]);

  if (!hydrated) {
    return (
      <div className="theme-night app-ground flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <span className="grid size-12 place-items-center rounded-xl border border-line/70 bg-surface text-accent shadow-[0_1px_2px_rgba(0,0,0,0.25)]">
          <Aperture className="size-6 animate-spin [animation-duration:2.4s]" aria-hidden />
        </span>
        <div>
          <p className="text-lg font-semibold tracking-[-0.02em]">Camera Calibration Lab</p>
          <p className="mt-1 text-sm text-ink-mute">Loading your workspace…</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('theme-night relative min-h-dvh overflow-x-clip')}>
      <div className="app-ground pointer-events-none fixed inset-0 -z-10" aria-hidden />

      <main className="relative mx-auto w-full max-w-[86rem] px-5 pb-20 pt-5 sm:px-8 sm:pt-7 lg:px-10">
        {showHome ? (
          <HomePage onEnter={enterWorkbench} />
        ) : (
          <>
            <StepNav onOpenLibrary={() => setLibraryOpen(true)} libraryCount={workspace.savedCalibrations.length} />
            <div key={workspace.step} className="mt-7 sm:mt-9">
              {workspace.step === 'capture' && <CapturePage onOpenTarget={openTargetPlanner} />}
              {workspace.step === 'calibrate' && <CalibratePage />}
              {workspace.step === 'compare' && <ComparePage />}
            </div>
          </>
        )}
      </main>

      {storageWarning && (
        <div className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-2xl">
          <Alert
            tone="warning"
            title="Local saving is unavailable"
            action={
              <Button variant="secondary" size="sm" onClick={dismissStorageWarning}>
                Dismiss
              </Button>
            }
          >
            {storageWarning}
          </Alert>
        </div>
      )}

      <LibraryDialog open={libraryOpen} onClose={() => setLibraryOpen(false)} />
    </div>
  );
}
