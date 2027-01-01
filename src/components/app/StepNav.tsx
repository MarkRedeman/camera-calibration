import { useEffect, useRef } from 'react';
import { Camera, Check, FileDown, FlipHorizontal2, FolderOpen, ScanLine } from 'lucide-react';
import type { StepId } from '@/domain/workspace';
import { cn } from '@/lib/cn';
import { useWorkspace } from '@/app/WorkspaceContext';

const STEPS: Array<{ id: StepId; label: string; short: string; icon: typeof Camera }> = [
  { id: 'target', label: 'Target', short: 'Print or 3D print a sheet', icon: FileDown },
  { id: 'capture', label: 'Capture', short: 'Photograph the checkerboard', icon: Camera },
  { id: 'calibrate', label: 'Calibrate', short: 'Solve intrinsics & extrinsics', icon: ScanLine },
  { id: 'compare', label: 'Compare', short: 'See before & after', icon: FlipHorizontal2 },
];

export function StepNav({
  onOpenLibrary,
  libraryCount = 0,
}: {
  onOpenLibrary?: () => void;
  libraryCount?: number;
}) {
  const { workspace, dispatch, stale } = useWorkspace();
  const currentIndex = STEPS.findIndex((step) => step.id === workspace.step);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);

  // On narrow screens the step strip scrolls horizontally; keep the active
  // tab in view when the workflow advances.
  useEffect(() => {
    const nav = scrollerRef.current;
    const active = activeRef.current;
    if (!nav || !active) return;
    if (nav.scrollWidth <= nav.clientWidth) return;
    const target = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    nav.scrollTo({ left: Math.max(0, target), behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [workspace.step]);

  const done = (id: StepId): boolean => {
    const index = STEPS.findIndex((step) => step.id === id);
    if (id === 'target') return workspace.images.length > 0 || workspace.savedCalibrations.length > 0;
    if (id === 'capture') return workspace.images.length > 0;
    if (id === 'calibrate') return !!workspace.currentResult && !stale;
    if (id === 'compare') return !!workspace.currentResult || workspace.savedCalibrations.length > 0;
    return index < currentIndex;
  };

  return (
    <nav aria-label="Calibration workflow" className="panel overflow-hidden p-1.5">
      <div className="flex items-stretch gap-1">
        <div ref={scrollerRef} className="scrollbar-thin flex min-w-0 flex-1 items-stretch gap-1 overflow-x-auto">
          {STEPS.map((step, index) => {
            const active = step.id === workspace.step;
            const complete = done(step.id) && !active;
            const Icon = step.icon;
            return (
              <button
                key={step.id}
                ref={active ? activeRef : undefined}
                type="button"
                onClick={() => dispatch({ type: 'setStep', step: step.id })}
                aria-current={active ? 'step' : undefined}
                aria-label={`Step ${index + 1}: ${step.label}`}
                className={cn(
                  'group flex min-w-[8.5rem] flex-1 items-center gap-3 rounded-[4px] border px-3 py-2.5 text-left transition-colors sm:min-w-0 sm:px-4',
                  active
                    ? 'border-signal-300 bg-signal-400 text-[#021a30] shadow-[0_10px_28px_-16px_rgba(0,199,253,0.55)]'
                    : 'border-transparent text-mist-300 hover:border-signal-300/25 hover:bg-intel-blue/25 hover:text-mist-100',
                )}
              >
                <span
                  className={cn(
                    'relative grid size-7 shrink-0 place-items-center rounded-[3px] border font-mono text-[0.7rem] font-semibold',
                    active
                      ? 'border-black/15 bg-ink-950/20'
                      : complete
                        ? 'border-signal-400/40 bg-signal-950/60 text-signal-300'
                        : 'border-signal-300/25 bg-ink-950/40 text-mist-400',
                  )}
                >
                  {complete ? <Check className="size-3.5" aria-hidden /> : <Icon className="size-3.5" aria-hidden />}
                </span>
                <span className="min-w-0">
                  <span
                    className={cn(
                      'block font-mono text-[0.6rem] font-medium uppercase tracking-[0.16em]',
                      active ? 'text-[#021a30]/65' : 'text-mist-500',
                    )}
                  >
                    Step {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="block truncate text-sm font-semibold">{step.label}</span>
                </span>
              </button>
            );
          })}
        </div>
        {onOpenLibrary && (
          <button
            type="button"
            onClick={onOpenLibrary}
            aria-label={libraryCount > 0 ? `Library, ${libraryCount} saved` : 'Library'}
            className="group flex shrink-0 items-center gap-2 rounded-[4px] border border-transparent px-3 text-mist-300 transition-colors hover:border-signal-300/25 hover:bg-intel-blue/25 hover:text-mist-100 sm:px-4"
          >
            <FolderOpen className="size-4 text-signal-300" aria-hidden />
            <span className="hidden text-sm font-semibold sm:inline">Library</span>
            {libraryCount > 0 && (
              <span className="num rounded-[2px] bg-signal-400/15 px-1.5 py-0.5 font-mono text-[0.62rem] text-signal-300">
                {libraryCount}
              </span>
            )}
          </button>
        )}
      </div>
    </nav>
  );
}
