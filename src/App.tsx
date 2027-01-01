import { Aperture } from 'lucide-react';
import { useWorkspace } from '@/app/WorkspaceContext';
import { useVisionEngine } from '@/lib/opencv/useVisionEngine';
import { useAppShell } from '@/app/useAppShell';
import { StepNav } from '@/components/app/StepNav';
import { ErrorBoundary } from '@/components/app/ErrorBoundary';
import { CapturePage } from '@/features/capture/CapturePage';
import { CalibratePage } from '@/features/calibrate/CalibratePage';
import { ComparePage } from '@/features/compare/ComparePage';
import { LibraryDialog } from '@/features/library/LibraryDialog';
import { HomePage } from '@/features/home/HomePage';
import { Alert, Button } from '@/components/ui/primitives';
import { SheetPage } from '@/features/targets/SheetPage';

export function App() {
  const { workspace, hydrated, storageWarning, dismissStorageWarning } = useWorkspace();
  // Warm the shared OpenCV worker as soon as the app is open, without adding
  // engine chrome to the interface.
  useVisionEngine();
  const shell = useAppShell(workspace.step);

  if (!hydrated) {
    return (
      <div className="theme-night app-ground flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <span className="grid size-12 place-items-center rounded-xl border border-line/70 bg-surface text-accent shadow-[0_1px_2px_rgba(0,0,0,0.25)]">
          <Aperture className="size-6 animate-spin [animation-duration:2.4s]" aria-hidden />
        </span>
        <div>
          <p className="text-lg font-semibold tracking-[-0.02em]">Camera Calibration Lab</p>
          <p role="status" className="mt-1 text-sm text-ink-mute">Loading your workspace…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="theme-night relative isolate min-h-dvh overflow-x-clip">
      <div className="app-ground pointer-events-none fixed inset-0 -z-10" aria-hidden />

      <main className="relative mx-auto w-full max-w-[86rem] px-3 pb-20 pt-3 min-[375px]:px-4 sm:px-8 sm:pt-7 lg:px-10">
        {shell.showHome ? (
          <ErrorBoundary>
            <HomePage onEnter={shell.enterWorkbench} />
          </ErrorBoundary>
        ) : (
          <>
            <StepNav onHome={shell.goHome} onOpenLibrary={shell.openLibrary} libraryCount={workspace.savedCalibrations.length} />
            <div key={workspace.step} className="enter-view mt-5 sm:mt-9">
              <ErrorBoundary>
                {workspace.step === 'sheet' && <SheetPage />}
                {workspace.step === 'capture' && <CapturePage />}
                {workspace.step === 'calibrate' && <CalibratePage />}
                {workspace.step === 'compare' && <ComparePage />}
              </ErrorBoundary>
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

      <ErrorBoundary>
        <LibraryDialog open={shell.libraryOpen} onClose={shell.closeLibrary} />
      </ErrorBoundary>
    </div>
  );
}
