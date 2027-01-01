import {
  AlertTriangle,
  ArrowRight,
  Check,
  ClipboardCopy,
  Download,
  Info,
  ScanLine,
  XCircle,
} from 'lucide-react';
import { Alert, Badge, Button, EmptyState, Metric, Panel, SectionHeading, Spinner } from '@/components/ui/primitives';
import { ChoiceCard } from '@/components/ui/choice-card';
import { useWorkspace } from '@/app/WorkspaceContext';
import { CalibrationNameField } from '@/components/app/CalibrationNameField';
import { useVisionEngine } from '@/lib/opencv/useVisionEngine';
import { formatNumber } from '@/lib/format';
import { innerCornerCount, isCharuco, targetLabel, type TargetSpec } from '@/features/targets/target';
import type { CalibrationModel } from '@/features/engine';
import type { CalibrationResult } from '@/features/calibrate/calibration';
import type { UseVisionEngineResult } from '@/lib/opencv/useVisionEngine';
import { useCalibrationExport, useSolveCalibration } from './useCalibrate';
import {
  ExtrinsicsPanel,
  IntrinsicsPanel,
  ViewErrorPanel,
  WarningsList,
} from './ResultPanels';

const MODEL_OPTIONS = [
  {
    id: 'standard' as const,
    title: 'Standard · 5 coefficients',
    tag: 'Recommended',
    detail: 'k1, k2, p1, p2, k3 — the right choice for most webcams, phone lenses and C-mount cameras.',
  },
  {
    id: 'rational' as const,
    title: 'Rational · 8 coefficients',
    tag: 'Wide lenses',
    detail: 'Adds k4, k5, k6 for stronger distortion. Needs well-spread views to avoid overfitting.',
  },
] as const;

function CalibrateEmptyState({ onGoCapture }: { onGoCapture: () => void }) {
  return (
    <div className="space-y-6">
      <SectionHeading title="Solve the camera from your photos." />
      <Panel>
        <EmptyState
          icon={<ScanLine className="size-5" aria-hidden />}
          title="No captured views yet"
          action={
            <Button variant="primary" icon={<ArrowRight className="size-4" aria-hidden />} onClick={onGoCapture}>
              Go to Capture
            </Button>
          }
        >
          Photograph your checkerboard from 15–20 different angles, then come back here to solve the intrinsics and
          per-view extrinsics.
        </EmptyState>
      </Panel>
    </div>
  );
}

function CalibrateStatusAlerts({
  engine,
  solveError,
  onDismissSolveError,
}: {
  engine: UseVisionEngineResult;
  solveError: string | null;
  onDismissSolveError: () => void;
}) {
  return (
    <>
      {engine.state.status === 'loading' && (
        <Alert tone="info" icon={<Spinner className="size-4" />} title="Starting OpenCV WebAssembly…">
          The engine loads once and stays in a background worker. Calibration will unlock as soon as it is ready.
        </Alert>
      )}
      {engine.state.status === 'error' && (
        <Alert
          tone="danger"
          icon={<XCircle className="size-4" />}
          title="OpenCV engine failed to load"
          action={
            <Button variant="secondary" size="sm" onClick={engine.retry}>
              Retry
            </Button>
          }
        >
          {engine.state.error ?? 'Unknown engine error.'}
        </Alert>
      )}
      {solveError && (
        <Alert
          tone="danger"
          icon={<AlertTriangle className="size-4" />}
          title="Calibration did not complete"
          action={
            <Button variant="ghost" size="sm" onClick={onDismissSolveError} aria-label="Dismiss calibration error">
              ×
            </Button>
          }
        >
          {solveError}
        </Alert>
      )}
    </>
  );
}

function DistortionModelPanel({
  model,
  targetSpec,
  enoughViews,
  includedCount,
  excludedCount,
  solving,
  result,
  stale,
  runDisabled,
  onModelChange,
  onRunSolve,
  onCancelSolve,
}: {
  model: CalibrationModel;
  targetSpec: TargetSpec;
  enoughViews: boolean;
  includedCount: number;
  excludedCount: number;
  solving: boolean;
  result: CalibrationResult | null;
  stale: boolean;
  runDisabled: boolean;
  onModelChange: (model: CalibrationModel) => void;
  onRunSolve: () => void;
  onCancelSolve: () => void;
}) {
  return (
    <Panel className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold tracking-[-0.02em]">Distortion model</h3>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-ink-mute">
            Start with Standard. Choose Rational only if straight lines stay bent near the edges with a wide lens.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-mute">
          <Badge tone={enoughViews ? 'signal' : 'amber'}>{includedCount} views included</Badge>
          {excludedCount > 0 && <Badge tone="muted">{excludedCount} excluded</Badge>}
          <Badge tone="neutral">
            {isCharuco(targetSpec) ? `up to ${innerCornerCount(targetSpec)}` : innerCornerCount(targetSpec)} corners /
            view
          </Badge>
        </div>
      </div>

      <div role="radiogroup" aria-label="Distortion model" className="grid gap-3 md:grid-cols-2">
        {MODEL_OPTIONS.map((option) => (
          <ChoiceCard
            key={option.id}
            role="radio"
            selected={model === option.id}
            disabled={solving}
            onClick={() => onModelChange(option.id)}
            title={option.title}
            tag={option.tag}
            description={option.detail}
          />
        ))}
      </div>

      {includedCount < 8 && (
        <Alert
          tone={enoughViews ? 'warning' : 'danger'}
          icon={<Info className="size-4" />}
          title={enoughViews ? 'A few more views would help' : 'Not enough views to solve'}
        >
          {enoughViews
            ? 'The solver can run, but fewer than eight views makes focal length and distortion hard to separate. Aim for 15–20.'
            : `You have ${includedCount} included view${includedCount === 1 ? '' : 's'}. Calibration needs at least 4.`}
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          size="lg"
          icon={solving ? undefined : <ScanLine className="size-4" aria-hidden />}
          loading={solving}
          disabled={runDisabled}
          onClick={onRunSolve}
        >
          {solving ? 'Solving camera…' : result ? (stale ? 'Re-solve calibration' : 'Solve again') : 'Run calibration'}
        </Button>
        {solving && (
          <Button variant="secondary" size="lg" onClick={onCancelSolve}>
            Cancel
          </Button>
        )}
      </div>
    </Panel>
  );
}

function CalibrationResultPanel({
  result,
  exportNote,
  onRename,
  onDownloadJson,
  onCopyJson,
}: {
  result: CalibrationResult;
  exportNote: string | null;
  onRename: (name: string) => void;
  onDownloadJson: () => void;
  onCopyJson: () => void;
}) {
  return (
    <Panel className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-[16rem] flex-1">
          <p className="eyebrow">Calibration result</p>
          <div className="mt-2 max-w-sm">
            <CalibrationNameField value={result.name} onCommit={onRename} className="h-11 text-base font-semibold" />
          </div>
          <p className="mt-2 text-xs text-ink-faint">
            {targetLabel(result.target)} · OpenCV {result.engine.opencvVersion}{' '}
            {result.engine.variant === 'threaded' ? 'multi-threaded' : 'single-threaded'} WASM ·{' '}
            {new Date(result.createdAt).toLocaleDateString()}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={<Download className="size-4" aria-hidden />} onClick={onDownloadJson}>
            Export JSON
          </Button>
          <Button variant="secondary" icon={<ClipboardCopy className="size-4" aria-hidden />} onClick={onCopyJson}>
            Copy JSON
          </Button>
        </div>
      </div>
      {exportNote && (
        <Alert tone="success" icon={<Check className="size-4" />}>
          {exportNote}
        </Alert>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="RMS reprojection error"
          testId="metric-rms"
          value={formatNumber(result.rmsReprojectionError, 3)}
          unit="px"
          tone={result.rmsReprojectionError <= 0.5 ? 'signal' : result.rmsReprojectionError <= 1 ? 'neutral' : 'amber'}
          hint="Around 1 px or less is a healthy fit."
        />
        <Metric
          label="Views in solve"
          value={result.quality.viewsIncluded}
          unit={result.quality.viewsExcluded > 0 ? `· ${result.quality.viewsExcluded} excluded` : 'views'}
        />
        <Metric
          label="Corners fitted"
          value={result.quality.totalCorners}
          unit="points"
          hint={
            isCharuco(result.target)
              ? `${result.quality.viewsIncluded} views; partial boards contribute fewer corners.`
              : `${result.quality.viewsIncluded} views × ${innerCornerCount(result.target)} corners.`
          }
        />
        <Metric
          label="Distortion model"
          value={result.model === 'rational' ? '8' : '5'}
          unit="coefficients"
          hint={
            result.model === 'rational' ? 'Rational (k1…k6, p1, p2).' : 'Standard (k1, k2, p1, p2, k3).'
          }
        />
      </div>
    </Panel>
  );
}

export function CalibratePage() {
  const { workspace, dispatch, includedImages, stale } = useWorkspace();
  const engine = useVisionEngine();
  const solve = useSolveCalibration({ workspace, dispatch, engine });
  const exportState = useCalibrationExport(workspace.currentResult);

  const result = workspace.currentResult;
  const engineReady = engine.state.status === 'ready';
  const excludedImages = workspace.images.filter((image) => workspace.excludedIds.includes(image.id));
  const enoughViews = includedImages.length >= 4;

  if (workspace.images.length === 0) {
    return <CalibrateEmptyState onGoCapture={() => dispatch({ type: 'setStep', step: 'capture' })} />;
  }

  const runDisabled = !engineReady || !enoughViews || solve.solving;

  const handleRunSolve = () => {
    exportState.clearExportNote();
    void solve.runSolve();
  };

  const setModel = (model: CalibrationModel) => {
    if (solve.solving || workspace.model === model) return;
    dispatch({ type: 'setModel', model });
    exportState.clearExportNote();
  };

  return (
    <div className="space-y-6">
      <SectionHeading
        title="Run the solve, then check the fit."
        actions={
          result && !stale ? (
            <Button
              variant="primary"
              iconAfter={<ArrowRight className="size-4" aria-hidden />}
              onClick={() => dispatch({ type: 'setStep', step: 'compare' })}
            >
              Compare before & after
            </Button>
          ) : undefined
        }
      >
        Solve the camera from your captured views, check the reprojection error, and exclude any photo that hurts the fit.
      </SectionHeading>

      <CalibrateStatusAlerts
        engine={engine}
        solveError={solve.error}
        onDismissSolveError={() => solve.setError(null)}
      />

      <DistortionModelPanel
        model={workspace.model}
        targetSpec={workspace.targetSpec}
        enoughViews={enoughViews}
        includedCount={includedImages.length}
        excludedCount={excludedImages.length}
        solving={solve.solving}
        result={result}
        stale={stale}
        runDisabled={runDisabled}
        onModelChange={setModel}
        onRunSolve={handleRunSolve}
        onCancelSolve={solve.cancelSolve}
      />

      {result && (
        <>
          {stale && (
            <Alert
              tone="warning"
              icon={<AlertTriangle className="size-4" />}
              title="This result is out of date"
              action={
                <Button variant="secondary" size="sm" onClick={handleRunSolve} disabled={runDisabled}>
                  Re-solve now
                </Button>
              }
            >
              The photos, included views, target, model or reference changed after this solve. Re-solve to update the
              values below.
            </Alert>
          )}

          <CalibrationResultPanel
            result={result}
            exportNote={exportState.exportNote}
            onRename={(name) => dispatch({ type: 'renameCalibration', calibrationId: result.id, name })}
            onDownloadJson={exportState.downloadJson}
            onCopyJson={exportState.copyJson}
          />

          <WarningsList result={result} />

          <div className="grid items-start gap-5 xl:grid-cols-2">
            <ViewErrorPanel
              images={workspace.images}
              result={result}
              excludedIds={workspace.excludedIds}
              onToggle={(imageId) => dispatch({ type: 'toggleExcluded', imageId })}
              disabled={solve.solving}
            />
            <IntrinsicsPanel result={result} />
          </div>

          <ExtrinsicsPanel
            result={result}
            images={workspace.images}
            referenceViewId={workspace.referenceViewId ?? result.referenceViewId}
            onSetReference={(imageId) => dispatch({ type: 'setReferenceView', imageId })}
            disabled={solve.solving}
          />

          {!stale && (
            <div className="flex justify-end">
              <Button
                variant="primary"
                size="lg"
                iconAfter={<ArrowRight className="size-4" aria-hidden />}
                onClick={() => dispatch({ type: 'setStep', step: 'compare' })}
              >
                Compare before & after
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
