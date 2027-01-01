import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import { Dialog } from '@/components/ui/dialog';
import { useWorkspace } from '@/app/WorkspaceContext';
import { validateTargetSpec } from './target';
import { TargetPlanner } from './TargetPlanner';

export function TargetPlannerDialog({
  open,
  onClose,
  onContinue,
}: {
  open: boolean;
  onClose: () => void;
  onContinue?: () => void;
}) {
  const { workspace, dispatch } = useWorkspace();
  const specErrors = useMemo(() => validateTargetSpec(workspace.targetSpec), [workspace.targetSpec]);

  const handleContinue = () => {
    dispatch({ type: 'setStep', step: 'capture' });
    onClose();
    onContinue?.();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Pick a target. Print it flat, or print it in 3D."
      description="Make one sheet and reuse it with every camera you calibrate. One geometry drives both the PDF sheet and the 3D plate."
      size="xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="primary"
            iconAfter={<ArrowRight className="size-4" aria-hidden />}
            disabled={specErrors.length > 0}
            onClick={handleContinue}
          >
            Continue to capture
          </Button>
        </>
      }
    >
      <TargetPlanner />
    </Dialog>
  );
}
