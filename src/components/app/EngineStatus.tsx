import type { UseVisionEngineResult } from '@/lib/opencv/useVisionEngine';
import { Alert, Button, Spinner } from '@/components/ui/primitives';

export function EngineStatus({ engine }: { engine: UseVisionEngineResult }) {
  if (engine.state.status === 'ready') return null;
  if (engine.state.status === 'error') {
    return (
      <Alert tone="danger" title="Calibration tools couldn’t load" action={
        <Button variant="secondary" onClick={engine.retry}>Retry</Button>
      }>
        Check your connection and try again.
      </Alert>
    );
  }
  return <Alert tone="info" icon={<Spinner className="size-4" />}>Preparing calibration tools…</Alert>;
}
