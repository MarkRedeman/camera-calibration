import { lazy, Suspense } from 'react';
import { ArrowRight, Printer } from 'lucide-react';
import { useWorkspace } from '@/app/WorkspaceContext';
import { Button, SectionHeading } from '@/components/ui/primitives';
import { validateTargetSpec } from './target';

const TargetPlanner = lazy(async () => ({ default: (await import('./TargetPlanner')).TargetPlanner }));

export function SheetPage() {
  const { workspace, dispatch } = useWorkspace();
  const invalid = validateTargetSpec(workspace.targetSpec).length > 0;
  return (
    <div className="grid items-end gap-5 lg:grid-cols-[1fr_auto]">
      <SectionHeading title="Choose a calibration sheet">
        Match the pattern and dimensions to your sheet. Already have a matching sheet? Skip printing and go straight to Capture.
      </SectionHeading>
      <Suspense fallback={<p role="status">Loading sheet preview…</p>}>
        <div className="col-span-full min-w-0 lg:row-start-2">
          <TargetPlanner />
        </div>
      </Suspense>
      <div className="flex flex-wrap items-center justify-between gap-2 max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:border-t max-lg:border-line max-lg:bg-paper/95 max-lg:pt-3 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-lg:backdrop-blur-md lg:col-start-2 lg:row-start-1">
        <a href="#print-sheet" className="flex items-center gap-2 px-2 py-3 text-sm font-medium text-accent lg:hidden">
          <Printer className="size-4" aria-hidden /> Print
        </a>
        <Button iconAfter={<ArrowRight className="size-4" aria-hidden />} disabled={invalid}
          onClick={() => dispatch({ type: 'setStep', step: 'capture' })}>
          Continue to capture
        </Button>
      </div>
    </div>
  );
}
