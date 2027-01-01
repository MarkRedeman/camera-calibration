import { useEffect, useRef, type RefObject } from 'react';
import { Aperture, Camera, Check, FlipHorizontal2, FolderOpen, ScanLine } from 'lucide-react';
import { tv } from 'tailwind-variants';
import type { StepId } from '@/features/workspace';
import { useWorkspace } from '@/app/WorkspaceContext';

const STEPS: Array<{ id: StepId; label: string; icon: typeof Camera }> = [
  { id: 'capture', label: 'Capture', icon: Camera },
  { id: 'calibrate', label: 'Calibrate', icon: ScanLine },
  { id: 'compare', label: 'Compare', icon: FlipHorizontal2 },
];

const stepButton = tv({
  slots: {
    root: 'inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium transition-colors sm:px-3.5',
    badge: 'num grid size-5 place-items-center rounded-full text-[0.66rem] font-semibold',
  },
  variants: {
    active: {
      true: {
        root: 'bg-ink text-surface',
        badge: 'bg-surface/15 text-surface',
      },
      false: {
        root: 'text-ink-mute hover:bg-paper-deep hover:text-ink',
        badge: 'bg-paper-deep text-ink-faint',
      },
    },
    complete: {
      true: {
        badge: 'bg-accent-soft text-accent',
      },
    },
  },
  defaultVariants: {
    active: false,
    complete: false,
  },
});

function StepButton({
  step,
  index,
  active,
  complete,
  onSelect,
  buttonRef,
}: {
  step: (typeof STEPS)[number];
  index: number;
  active: boolean;
  complete: boolean;
  onSelect: () => void;
  buttonRef?: RefObject<HTMLButtonElement | null>;
}) {
  const slots = stepButton({ active, complete });
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onSelect}
      aria-current={active ? 'step' : undefined}
      aria-label={`Step ${index + 1}: ${step.label}`}
      className={slots.root()}
    >
      <span className={slots.badge()}>{complete ? <Check className="size-3" aria-hidden /> : index + 1}</span>
      {step.label}
    </button>
  );
}

function LibraryButton({
  libraryCount,
  onOpenLibrary,
}: {
  libraryCount: number;
  onOpenLibrary: () => void;
}) {
  return (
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
  );
}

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
            <StepButton
              key={step.id}
              step={step}
              index={index}
              active={active}
              complete={complete}
              onSelect={() => dispatch({ type: 'setStep', step: step.id })}
              buttonRef={active ? activeRef : undefined}
            />
          );
        })}
      </div>

      {onOpenLibrary && <LibraryButton libraryCount={libraryCount} onOpenLibrary={onOpenLibrary} />}
    </nav>
  );
}
