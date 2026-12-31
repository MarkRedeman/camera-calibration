import { useEffect, useState } from 'react';
import { Aperture, FolderOpen, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '@/app/WorkspaceContext';
import { useVisionEngine } from '@/lib/opencv/useVisionEngine';
import { EnginePill } from '@/components/app/EnginePill';
import { StepNav } from '@/components/app/StepNav';
import { TargetsPage } from '@/features/targets/TargetsPage';
import { CapturePage } from '@/features/capture/CapturePage';
import { CalibratePage } from '@/features/calibrate/CalibratePage';
import { ComparePage } from '@/features/compare/ComparePage';
import { LibraryDialog } from '@/features/library/LibraryDialog';
import { Alert, Button, Spinner } from '@/components/ui/primitives';

const STEP_TITLES: Record<string, string> = {
  target: 'Target',
  capture: 'Capture',
  calibrate: 'Calibrate',
  compare: 'Compare',
};

export function App() {
  const { workspace, dispatch, hydrated, storageWarning, dismissStorageWarning } = useWorkspace();
  const engine = useVisionEngine();
  const [libraryOpen, setLibraryOpen] = useState(false);

  useEffect(() => {
    document.title = `${STEP_TITLES[workspace.step] ?? 'Calibrate'} · Camera Calibration Lab`;
    window.scrollTo({ top: 0 });
  }, [workspace.step]);

  if (!hydrated) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <span className="grid size-12 place-items-center rounded-2xl border border-signal-400/25 bg-signal-950/60 text-signal-300">
          <Aperture className="size-6 animate-spin [animation-duration:2.4s]" aria-hidden />
        </span>
        <div>
          <p className="text-lg font-semibold tracking-[-0.02em]">Camera Calibration Lab</p>
          <p className="mt-1 text-sm text-mist-500">Restoring your local workspace…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <div className="tech-grid pointer-events-none fixed inset-0 -z-10 opacity-70" aria-hidden />
      <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[32rem] bg-gradient-to-b from-signal-500/[0.06] to-transparent" aria-hidden />

      <header className="sticky top-0 z-30 border-b border-white/6 bg-ink-950/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[92rem] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => dispatch({ type: 'setStep', step: 'target' })}
            className="group flex items-center gap-3 rounded-xl text-left"
            aria-label="Camera Calibration Lab — go to the start"
          >
            <span className="relative grid size-9 place-items-center rounded-xl border border-signal-400/30 bg-signal-950/70 text-signal-300 shadow-[0_0_28px_-10px_rgba(52,214,188,0.8)] transition-colors group-hover:border-signal-300/50">
              <Aperture className="size-[1.15rem]" aria-hidden />
            </span>
            <span className="leading-tight">
              <span className="block whitespace-nowrap text-[0.95rem] font-semibold tracking-[-0.025em] text-mist-100">
                <span className="sm:hidden">Calibration Lab</span>
                <span className="hidden sm:inline">Camera Calibration Lab</span>
              </span>
              <span className="hidden text-[0.65rem] font-medium uppercase tracking-[0.17em] text-mist-500 sm:block">
                Intrinsics · extrinsic poses · straight lines
              </span>
            </span>
          </button>

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 text-xs text-mist-500 xl:inline-flex">
              <ShieldCheck className="size-3.5 text-signal-400" aria-hidden />
              Photos stay on this device
            </span>
            <EnginePill engine={engine} />
            <Button
              variant="secondary"
              size="sm"
              icon={<FolderOpen className="size-3.5" aria-hidden />}
              onClick={() => setLibraryOpen(true)}
            >
              <span className="hidden sm:inline">Library</span>
              {workspace.savedCalibrations.length > 0 && (
                <span className="num rounded-full bg-signal-400/15 px-1.5 py-0.5 text-[0.65rem] text-signal-300">
                  {workspace.savedCalibrations.length}
                </span>
              )}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[88rem] px-4 pb-16 pt-5 sm:px-6 sm:pt-7 lg:px-8">
        <StepNav />
        <div key={workspace.step} className="mt-6 sm:mt-8">
          {workspace.step === 'target' && <TargetsPage />}
          {workspace.step === 'capture' && <CapturePage />}
          {workspace.step === 'calibrate' && <CalibratePage />}
          {workspace.step === 'compare' && <ComparePage />}
        </div>
      </main>

      <footer className="border-t border-white/6">
        <div className="mx-auto flex max-w-[88rem] flex-col gap-2 px-4 py-6 text-xs text-mist-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>OpenCV 4.13.0 compiled to WebAssembly · Comlink workers · React, Rsbuild &amp; Tailwind CSS.</p>
          <p className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-signal-400" aria-hidden />
            No uploads. No analytics. Your photos never leave this browser.
          </p>
        </div>
      </footer>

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

      {engine.state.status === 'idle' && (
        <span className="pointer-events-none fixed bottom-4 right-4 inline-flex items-center gap-2 rounded-full border border-white/8 bg-ink-900/80 px-3 py-1.5 text-xs text-mist-400 backdrop-blur">
          <Spinner className="size-3.5" /> Starting engine
        </span>
      )}
    </div>
  );
}
