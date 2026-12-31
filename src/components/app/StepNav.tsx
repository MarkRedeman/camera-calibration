import { Camera, Check, FileDown, FlipHorizontal2, ScanLine } from 'lucide-react';
import type { StepId } from '@/domain/workspace';
import { cn } from '@/lib/cn';
import { useWorkspace } from '@/app/WorkspaceContext';

const STEPS: Array<{ id: StepId; label: string; short: string; icon: typeof Camera }> = [
  { id: 'target', label: 'Target', short: 'Print or 3D print a sheet', icon: FileDown },
  { id: 'capture', label: 'Capture', short: 'Photograph the checkerboard', icon: Camera },
  { id: 'calibrate', label: 'Calibrate', short: 'Solve intrinsics & extrinsics', icon: ScanLine },
  { id: 'compare', label: 'Compare', short: 'See before & after', icon: FlipHorizontal2 },
];

export function StepNav() {
  const { workspace, dispatch, stale } = useWorkspace();
  const currentIndex = STEPS.findIndex((step) => step.id === workspace.step);

  const done = (id: StepId): boolean => {
    const index = STEPS.findIndex((step) => step.id === id);
    if (id === 'target') return workspace.images.length > 0 || workspace.savedCalibrations.length > 0;
    if (id === 'capture') return workspace.images.length > 0;
    if (id === 'calibrate') return !!workspace.currentResult && !stale;
    if (id === 'compare') return !!workspace.currentResult || workspace.savedCalibrations.length > 0;
    return index < currentIndex;
  };

  return (
    <nav aria-label="Calibration workflow" className="panel flex items-stretch gap-1 overflow-x-auto p-1.5">
      {STEPS.map((step, index) => {
        const active = step.id === workspace.step;
        const complete = done(step.id) && !active;
        const Icon = step.icon;
        return (
          <button
            key={step.id}
            type="button"
            onClick={() => dispatch({ type: 'setStep', step: step.id })}
            aria-current={active ? 'step' : undefined}
            aria-label={`Step ${index + 1}: ${step.label}`}
            className={cn(
              'group flex min-w-[8.5rem] flex-1 items-center gap-3 rounded-[0.85rem] px-3 py-2.5 text-left transition-colors sm:min-w-0 sm:px-4',
              active ? 'bg-signal-400 text-[#04211d] shadow-[0_10px_28px_-16px_rgba(52,214,188,0.9)]' : 'text-mist-300 hover:bg-white/[0.05] hover:text-mist-100',
            )}
          >
            <span
              className={cn(
                'relative grid size-7 shrink-0 place-items-center rounded-lg border text-[0.7rem] font-semibold',
                active ? 'border-black/10 bg-black/10' : complete ? 'border-signal-400/30 bg-signal-950/60 text-signal-300' : 'border-white/10 bg-black/20 text-mist-400',
              )}
            >
              {complete ? <Check className="size-3.5" aria-hidden /> : <Icon className="size-3.5" aria-hidden />}
            </span>
            <span className="min-w-0">
              <span className={cn('block text-[0.68rem] font-semibold uppercase tracking-[0.14em]', active ? 'text-[#04211d]/60' : 'text-mist-500')}>
                Step {index + 1}
              </span>
              <span className="block truncate text-sm font-semibold">{step.label}</span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}
