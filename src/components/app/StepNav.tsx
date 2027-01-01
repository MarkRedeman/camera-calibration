import { Camera, Check, FlipHorizontal2, FolderOpen, Printer, ScanLine } from 'lucide-react';
import { AppLogo } from './AppLogo';
import { validateTargetSpec } from '@/features/targets/target';
import { tv } from 'tailwind-variants';
import type { StepId } from '@/features/workspace';
import { useWorkspace } from '@/app/WorkspaceContext';

const STEPS: Array<{ id: StepId; label: string; icon: typeof Camera }> = [
  { id: 'sheet', label: 'Sheet', icon: Printer },
  { id: 'capture', label: 'Capture', icon: Camera },
  { id: 'calibrate', label: 'Calibrate', icon: ScanLine },
  { id: 'compare', label: 'Compare', icon: FlipHorizontal2 },
];

const stepButton = tv({
  slots: {
    root: 'inline-flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors min-[375px]:text-sm md:px-2 lg:px-3.5 disabled:opacity-40',
    badge: 'hidden size-5 place-items-center rounded-full text-xs font-semibold min-[480px]:grid',
  },
  variants: {
    active: {
      true: {
        root: 'bg-accent-bright/15 text-accent ring-1 ring-inset ring-accent-bright/50',
        badge: 'text-accent-bright',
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
  disabled,
  onSelect,
}: {
  step: (typeof STEPS)[number];
  index: number;
  active: boolean;
  complete: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const slots = stepButton({ active, complete });
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      aria-current={active ? 'step' : undefined}
      aria-label={`Step ${index + 1}: ${step.label}`}
      className={slots.root()}
    >
      <span className={slots.badge()}>{complete ? <Check className="size-4" aria-hidden /> : <step.icon className="size-4" aria-hidden />}</span>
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
      className="col-start-2 row-start-1 inline-flex h-11 min-w-11 items-center justify-center gap-2 justify-self-end rounded-lg px-2 text-sm font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink min-[920px]:col-start-3"
    >
      <FolderOpen className="size-4 text-accent" aria-hidden />
      <span className="hidden min-[390px]:inline">Library</span>
      {libraryCount > 0 && (
        <span className="num rounded-full bg-accent-soft px-1.5 py-0.5 text-xs font-semibold text-accent">
          {libraryCount}
        </span>
      )}
    </button>
  );
}

export function StepNav({
  onHome,
  onOpenLibrary,
  libraryCount = 0,
}: {
  onHome: () => void;
  onOpenLibrary?: () => void;
  libraryCount?: number;
}) {
  const { workspace, dispatch, stale } = useWorkspace();
  const invalidSheet = validateTargetSpec(workspace.targetSpec).length > 0;

  const done = (id: StepId): boolean => {
    if (id === 'sheet') return true;
    if (id === 'capture') return workspace.images.length >= 4;
    if (id === 'calibrate') return !!workspace.currentResult && !stale;
    if (id === 'compare') return !!workspace.currentResult || workspace.savedCalibrations.length > 0;
    return false;
  };

  return (
    <nav aria-label="Calibration workflow" className="grid grid-cols-[1fr_auto] items-center gap-1 border-b border-line/70 pb-2 min-[920px]:grid-cols-[1fr_auto_1fr] min-[920px]:pb-4">
      <button type="button" onClick={onHome} aria-label="Camera Calibration Lab home" title="Back to home"
        className="inline-flex h-11 items-center justify-self-start rounded-lg text-ink transition-colors hover:text-accent">
        <AppLogo />
      </button>

      <div className="col-span-full row-start-2 grid grid-cols-4 gap-1 min-[920px]:col-span-1 min-[920px]:col-start-2 min-[920px]:row-start-1 min-[920px]:flex">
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
              disabled={step.id !== 'sheet' && invalidSheet}
              onSelect={() => dispatch({ type: 'setStep', step: step.id })}
            />
          );
        })}
      </div>

      {onOpenLibrary && <LibraryButton libraryCount={libraryCount} onOpenLibrary={onOpenLibrary} />}
    </nav>
  );
}
