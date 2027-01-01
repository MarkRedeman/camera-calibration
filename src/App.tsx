import { useEffect, useState } from 'react';
import { Aperture } from 'lucide-react';
import { useWorkspace } from '@/app/WorkspaceContext';
import { useVisionEngine } from '@/lib/opencv/useVisionEngine';
import { StepNav } from '@/components/app/StepNav';
import { TargetsPage } from '@/features/targets/TargetsPage';
import { CapturePage } from '@/features/capture/CapturePage';
import { CalibratePage } from '@/features/calibrate/CalibratePage';
import { ComparePage } from '@/features/compare/ComparePage';
import { LibraryDialog } from '@/features/library/LibraryDialog';
import { HomePage } from '@/features/home/HomePage';
import { Alert, Button } from '@/components/ui/primitives';

const STEP_TITLES: Record<string, string> = {
  target: 'Target',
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

  useEffect(() => {
    document.title = showHome
      ? 'Camera Calibration Lab · Browser-based camera calibration'
      : `${STEP_TITLES[workspace.step] ?? 'Calibrate'} · Camera Calibration Lab`;
    window.scrollTo({ top: 0 });
  }, [workspace.step, showHome]);

  if (!hydrated) {
    return (
      <div className="tech-grid flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <span className="grid size-12 place-items-center rounded-[4px] border border-signal-400/40 bg-intel-blue/25 text-signal-300">
          <Aperture className="size-6 animate-spin [animation-duration:2.4s]" aria-hidden />
        </span>
        <div>
          <p className="text-lg font-semibold uppercase tracking-[0.04em]">Camera Calibration Lab</p>
          <p className="mt-1 font-mono text-[0.68rem] uppercase tracking-[0.16em] text-mist-500">Restoring local drawing sheet…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <div className="tech-grid pointer-events-none fixed inset-0 -z-10 opacity-80" aria-hidden />
      <div
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[32rem] bg-gradient-to-b from-intel-cyan/[0.06] via-intel-blue/[0.08] to-transparent"
        aria-hidden
      />

      <main className="relative mx-auto w-full max-w-[88rem] px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        {showHome ? (
          <HomePage onEnter={() => setShowHome(false)} />
        ) : (
          <>
            <StepNav onOpenLibrary={() => setLibraryOpen(true)} libraryCount={workspace.savedCalibrations.length} />
            <div key={workspace.step} className="mt-6 sm:mt-8">
              {workspace.step === 'target' && <TargetsPage />}
              {workspace.step === 'capture' && <CapturePage />}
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
