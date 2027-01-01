import { useCallback, useEffect, useState } from 'react';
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
import { HomePage } from '@/features/home/HomePage';
import { Alert, Button, Spinner } from '@/components/ui/primitives';

const STEP_TITLES: Record<string, string> = {
  target: 'Target',
  capture: 'Capture',
  calibrate: 'Calibrate',
  compare: 'Compare',
};

const DRAWING_BLOCK = [
  { label: 'Project', value: 'Camera Calibration Lab' },
  { label: 'Drawing', value: 'CCL-001 · Rev A' },
  { label: 'Projection', value: 'Pinhole + k/p distortion' },
  { label: 'Units', value: 'Millimetres · pixels' },
];

export function App() {
  const { workspace, dispatch, hydrated, storageWarning, dismissStorageWarning } = useWorkspace();
  const engine = useVisionEngine();
  const [libraryOpen, setLibraryOpen] = useState(false);
  // null = follow the persisted first-visit flag; true/false lets the brand
  // link reopen the landing page and the CTA return to the workbench.
  const [homeOverride, setHomeOverride] = useState<boolean | null>(null);
  const showHome = homeOverride ?? !workspace.enteredWorkbench;

  const enterWorkbench = useCallback(() => {
    setHomeOverride(false);
    if (!workspace.enteredWorkbench) dispatch({ type: 'enterWorkbench' });
  }, [dispatch, workspace.enteredWorkbench]);

  const openHome = useCallback(() => {
    setHomeOverride(true);
  }, []);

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

      {/* Drafting-sheet rulers on wide monitors. */}
      <div
        className="blueprint-ruler-x pointer-events-none fixed inset-x-0 top-16 z-20 hidden h-2 border-b border-signal-300/10 2xl:block"
        aria-hidden
      />
      <div
        className="blueprint-ruler-y pointer-events-none fixed bottom-0 left-0 top-16 z-20 hidden w-2 border-r border-signal-300/10 2xl:block"
        aria-hidden
      />
      <div
        className="blueprint-ruler-y pointer-events-none fixed bottom-0 right-0 top-16 z-20 hidden w-2 border-l border-signal-300/10 2xl:block"
        aria-hidden
      />

      <header className="sticky top-0 z-30 border-b border-signal-300/15 bg-[#031a33]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[92rem] items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={openHome}
            className="group flex items-center gap-3 rounded-[4px] text-left"
            aria-label="Camera Calibration Lab — home"
          >
            <span className="relative grid size-9 place-items-center rounded-[4px] border border-signal-400/50 bg-intel-blue/30 text-signal-300 shadow-[0_0_28px_-12px_rgba(0,199,253,0.9)] transition-colors group-hover:border-signal-300 group-hover:bg-intel-blue/45">
              <Aperture className="size-[1.15rem]" aria-hidden />
              <span className="absolute -left-px -top-px size-2 border-l-2 border-t-2 border-signal-300" aria-hidden />
              <span className="absolute -bottom-px -right-px size-2 border-b-2 border-r-2 border-signal-300" aria-hidden />
            </span>
            <span className="leading-tight">
              <span className="block whitespace-nowrap text-[0.95rem] font-semibold uppercase tracking-[0.02em] text-mist-100">
                <span className="sm:hidden">Calibration</span>
                <span className="hidden sm:inline">Camera Calibration Lab</span>
              </span>
              <span className="hidden font-mono text-[0.58rem] font-medium uppercase tracking-[0.17em] text-mist-500 sm:block">
                Intrinsics · extrinsic poses · straight lines
              </span>
            </span>
          </button>

          <div className="ml-auto flex items-center gap-2">
            <div className="mr-1 hidden border-l border-signal-300/15 pl-3 text-right leading-tight xl:block" aria-hidden>
              <span className="block font-mono text-[0.56rem] uppercase tracking-[0.18em] text-mist-500">DWG NO.</span>
              <span className="num block text-[0.68rem] font-medium text-signal-300">CCL-001 / REV A</span>
            </div>
            <span className="hidden items-center gap-1.5 font-mono text-[0.62rem] uppercase tracking-[0.08em] text-mist-500 2xl:inline-flex">
              <ShieldCheck className="size-3.5 text-signal-400" aria-hidden />
              Photos stay on this device
            </span>
            <EnginePill engine={engine} />
            {(!showHome || workspace.savedCalibrations.length > 0) && (
              <Button
                variant="secondary"
                size="sm"
                icon={<FolderOpen className="size-3.5" aria-hidden />}
                onClick={() => setLibraryOpen(true)}
              >
                <span className="hidden sm:inline">Library</span>
                {workspace.savedCalibrations.length > 0 && (
                  <span className="num rounded-[2px] bg-signal-400/15 px-1.5 py-0.5 text-[0.62rem] text-signal-300">
                    {workspace.savedCalibrations.length}
                  </span>
                )}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-[88rem] px-4 pb-16 pt-5 sm:px-6 sm:pt-6 lg:px-8">
        {showHome ? (
          <HomePage onEnter={enterWorkbench} />
        ) : (
          <>
            <div className="mb-3 hidden items-center justify-between font-mono text-[0.6rem] uppercase tracking-[0.18em] text-mist-500 md:flex" aria-hidden>
              <span>Sheet 01 / Calibration workflow</span>
              <span className="inline-flex items-center gap-2 text-signal-300/70">
                Projection · pinhole + radial / tangential
                <span className="blueprint-barcode block h-2.5 w-20 text-signal-300/50" />
              </span>
            </div>
            <StepNav />
            <div key={workspace.step} className="mt-6 sm:mt-8">
              {workspace.step === 'target' && <TargetsPage />}
              {workspace.step === 'capture' && <CapturePage />}
              {workspace.step === 'calibrate' && <CalibratePage />}
              {workspace.step === 'compare' && <ComparePage />}
            </div>
          </>
        )}
      </main>

      <footer className="relative border-t border-signal-300/15 bg-[#02162c]/70">
        <div className="mx-auto max-w-[88rem] px-4 py-7 sm:px-6 lg:px-8">
          <div className="grid gap-px overflow-hidden rounded-[4px] border border-signal-300/20 bg-signal-300/20 font-mono sm:grid-cols-2 lg:grid-cols-4">
            {DRAWING_BLOCK.map((field) => (
              <div key={field.label} className="bg-[#041e3a] px-4 py-3">
                <p className="text-[0.58rem] uppercase tracking-[0.18em] text-mist-500">{field.label}</p>
                <p className="mt-1 text-[0.72rem] text-mist-200">{field.value}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2 text-xs text-mist-500 sm:flex-row sm:items-center sm:justify-between">
            <p>OpenCV 4.13.0 compiled to WebAssembly · Comlink workers · React, Rsbuild &amp; Tailwind CSS.</p>
            <p className="inline-flex items-center gap-2 font-mono text-[0.62rem] uppercase tracking-[0.1em] text-mist-400">
              <ShieldCheck className="size-3.5 text-signal-400" aria-hidden />
              No uploads. No analytics. Photos never leave this browser.
            </p>
          </div>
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
        <span className="pointer-events-none fixed bottom-4 right-4 inline-flex items-center gap-2 rounded-[4px] border border-signal-300/20 bg-ink-900/85 px-3 py-1.5 font-mono text-[0.64rem] text-mist-400 backdrop-blur">
          <Spinner className="size-3.5" /> Starting engine
        </span>
      )}
    </div>
  );
}
