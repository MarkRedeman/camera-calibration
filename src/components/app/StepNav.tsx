import { useEffect, useRef } from 'react';
import { Aperture, Camera, Check, FlipHorizontal2, FolderOpen, ScanLine } from 'lucide-react';
import type { StepId } from '@/domain/workspace';
import { cn } from '@/lib/cn';
import { useWorkspace } from '@/app/WorkspaceContext';

const STEPS: Array<{ id: StepId; label: string; icon: typeof Camera }> = [
  { id: 'capture', label: 'Capture', icon: Camera },
  { id: 'calibrate', label: 'Calibrate', icon: ScanLine },
  { id: 'compare', label: 'Compare', icon: FlipHorizontal2 },
];

export function StepNav({
  onOpenLibrary,
  libraryCount = 0,
}: {
  onOpenLibrary?: () => void;
  libraryCount?: number;
}) {
  const { workspace, dispatch, stale } = useWorkspace();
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
    if (id === 'capture') return workspace.images.length > 0;
    if (id === 'calibrate') return !!workspace.currentResult && !stale;
    if (id === 'compare') return !!workspace.currentResult || workspace.savedCalibrations.length > 0;
    return false;
  };

  return (
    <nav aria-label="Calibration workflow" className="flex flex-wrap items-center gap-3 border-b border-line/70 pb-4">
      <span className="hidden shrink-0 items-center gap-2.5 md:inline-flex">
        <span className="grid size-8 place-items-center rounded-lg bg-ink text-surface">
          <Aperture className="size-4" aria-hidden />
        </span>
        <span className="text-sm font-semibold tracking-[-0.02em] text-ink">Camera Calibration Lab</span>
      </span>

      <div ref={scrollerRef} className="scrollbar-thin flex min-w-0 flex-1 items-center gap-1 overflow-x-auto md:justify-center">
        {STEPS.map((step, index) => {
          const active = step.id === workspace.step;
          const complete = done(step.id) && !active;
          return (
            <button
              key={step.id}
              ref={active ? activeRef : undefined}
              type="button"
              onClick={() => dispatch({ type: 'setStep', step: step.id })}
              aria-current={active ? 'step' : undefined}
              aria-label={`Step ${index + 1}: ${step.label}`}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium transition-colors sm:px-3.5',
                active ? 'bg-ink text-surface' : 'text-ink-mute hover:bg-paper-deep hover:text-ink',
              )}
            >
              <span
                className={cn(
                  'num grid size-5 place-items-center rounded-full text-[0.66rem] font-semibold',
                  active
                    ? 'bg-surface/15 text-surface'
                    : complete
                      ? 'bg-accent-soft text-accent'
                      : 'bg-paper-deep text-ink-faint',
                )}
              >
                {complete ? <Check className="size-3" aria-hidden /> : index + 1}
              </span>
              {step.label}
            </button>
          );
        })}
      </div>

      {onOpenLibrary && (
        <button
          type="button"
          onClick={onOpenLibrary}
          aria-label={libraryCount > 0 ? `Library, ${libraryCount} saved` : 'Library'}
          className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-line/80 bg-surface px-3.5 text-sm font-medium text-ink-soft transition-colors hover:border-ink/30 hover:bg-paper-deep hover:text-ink"
        >
          <FolderOpen className="size-4 text-accent" aria-hidden />
          <span className="hidden sm:inline">Library</span>
          {libraryCount > 0 && (
            <span className="num rounded-full bg-accent-soft px-1.5 py-0.5 text-[0.68rem] font-semibold text-accent">
              {libraryCount}
            </span>
          )}
        </button>
      )}
    </nav>
  );
}
