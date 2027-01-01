import { useCallback, useRef, useState } from 'react';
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
import { useWorkspace } from '@/app/WorkspaceContext';
import { CalibrationNameField } from '@/components/app/CalibrationNameField';
import { useVisionEngine } from '@/lib/opencv/useVisionEngine';
import { solveWorkspace } from '@/lib/calibration/service';
import { computeSolveFingerprint } from '@/lib/calibration/fingerprint';
import { copyText, formatNumber } from '@/lib/images';
import { downloadText } from '@/lib/download';
import { innerCornerCount, isCharuco, targetLabel } from '@/domain/target';
import { calibrationFileName, calibrationJson } from '@/lib/calibration/export';
import type { CalibrationModel } from '@/domain/engine';
import {
  ExtrinsicsPanel,
  IntrinsicsPanel,
  ViewErrorPanel,
  WarningsList,
} from './ResultPanels';

export function CalibratePage() {
  const { workspace, dispatch, includedImages, stale } = useWorkspace();
  const engine = useVisionEngine();
  const [solving, setSolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const attemptRef = useRef(0);

  const result = workspace.currentResult;
  const engineReady = engine.state.status === 'ready';
  const excludedImages = workspace.images.filter((image) => workspace.excludedIds.includes(image.id));
  const enoughViews = includedImages.length >= 4;

  const runSolve = useCallback(async () => {
    if (solving) return;
    if (engine.state.status !== 'ready') {
      setError('The OpenCV engine is not ready yet. Wait for it to finish loading, then try again.');
      return;
    }
    const attempt = ++attemptRef.current;
    setSolving(true);
    setError(null);
    setExportNote(null);
    try {
      const outcome = await solveWorkspace(engine.client, workspace, engine.state.info);
      if (attempt !== attemptRef.current) return;
      dispatch({ type: 'solveSucceeded', result: outcome.result, fingerprint: outcome.fingerprint });
    } catch (solveError) {
      if (attempt !== attemptRef.current) return;
      setError(solveError instanceof Error ? solveError.message : 'Calibration failed unexpectedly.');
    } finally {
      if (attempt === attemptRef.current) setSolving(false);
    }
  }, [dispatch, engine.client, engine.state, solving, workspace]);

  const cancelSolve = () => {
    attemptRef.current += 1;
    setSolving(false);
    setError('Calibration cancelled. The engine is restarting; try again in a moment.');
    engine.client.cancelPendingWork();
    engine.retry();
  };

  const setModel = (model: CalibrationModel) => {
    if (solving || workspace.model === model) return;
    dispatch({ type: 'setModel', model });
    setExportNote(null);
  };

  if (workspace.images.length === 0) {
    return (
      <div className="space-y-6">
        <SectionHeading eyebrow="Step 3 · Calibrate" title="Solve the camera from your photos." />
        <Panel>
          <EmptyState
            icon={<ScanLine className="size-5" aria-hidden />}
            title="No captured views yet"
            action={
              <Button variant="primary" icon={<ArrowRight className="size-4" aria-hidden />} onClick={() => dispatch({ type: 'setStep', step: 'capture' })}>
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

  const currentFingerprint = workspace.workingFrame
    ? computeSolveFingerprint(workspace.targetSpec, workspace.model, includedImages)
    : null;

  const runDisabled = !engineReady || !enoughViews || solving;

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Step 3 · Calibrate"
        title="Solve intrinsics and extrinsics with OpenCV."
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
        OpenCV fits a pinhole camera matrix and lens distortion model to every detected corner, then uses
        Levenberg–Marquardt refinement to minimise the reprojection error. You get the nine intrinsic values plus a
        rotation and translation for every calibration view.
      </SectionHeading>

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
      {error && (
        <Alert
          tone="danger"
          icon={<AlertTriangle className="size-4" />}
          title="Calibration did not complete"
          action={
            <Button variant="ghost" size="sm" onClick={() => setError(null)} aria-label="Dismiss calibration error">
              ×
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      <Panel className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Solve setup</p>
            <h3 className="mt-1 text-lg font-semibold tracking-[-0.02em]">Distortion model</h3>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-mist-400">
              Choose how much lens freedom OpenCV gets. Start with the standard model; try rational if your wide lens
              still leaves visibly bent lines near the edges.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-mist-400">
            <Badge tone={enoughViews ? 'signal' : 'amber'}>{includedImages.length} views included</Badge>
            {excludedImages.length > 0 && <Badge tone="muted">{excludedImages.length} excluded</Badge>}
            <Badge tone="neutral">
              {isCharuco(workspace.targetSpec) ? `up to ${innerCornerCount(workspace.targetSpec)}` : innerCornerCount(workspace.targetSpec)} corners / view
            </Badge>
          </div>
        </div>

        <div role="radiogroup" aria-label="Distortion model" className="grid gap-3 md:grid-cols-2">
          {(
            [
              {
                id: 'standard' as const,
                title: 'Standard · 5 coefficients',
                tag: 'Recommended default',
                detail: 'k1, k2, p1, p2, k3 — radial and tangential distortion. The right choice for most webcams, phone lenses and C-mount cameras.',
              },
              {
                id: 'rational' as const,
                title: 'Rational · 8 coefficients',
                tag: 'For wide / action lenses',
                detail: 'Adds k4, k5, k6 for stronger radial distortion. More flexible, but needs more well-spread views to avoid overfitting.',
              },
            ] as const
          ).map((option) => {
            const selected = workspace.model === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={solving}
                onClick={() => setModel(option.id)}
                className={`rounded-lg border p-4 text-left transition-colors disabled:cursor-not-allowed ${
                  selected
                    ? 'border-signal-400/45 bg-signal-950/40 shadow-[inset_0_0_0_1px_rgba(0,199,253,0.18)]'
                    : 'border-signal-300/15 bg-ink-950/30 hover:border-signal-300/35 hover:bg-white/[0.03]'
                }`}
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-mist-100">{option.title}</span>
                  <span
                    className={`grid size-5 place-items-center rounded-full border ${
                      selected ? 'border-signal-400 bg-signal-400 text-[#021a30]' : 'border-signal-300/25 text-transparent'
                    }`}
                  >
                    <Check className="size-3" aria-hidden />
                  </span>
                </span>
                <span className="mt-1 block text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-signal-300/80">{option.tag}</span>
                <span className="mt-2 block text-xs leading-5 text-mist-400">{option.detail}</span>
              </button>
            );
          })}
        </div>

        {includedImages.length < 8 && (
          <Alert tone={enoughViews ? 'warning' : 'danger'} icon={<Info className="size-4" />} title={enoughViews ? 'A few more views would help' : 'Not enough views to solve'}>
            {enoughViews
              ? 'The solver can run, but fewer than eight views makes focal length and distortion hard to separate. 15–20 well-spread views are recommended.'
              : `You have ${includedImages.length} included view${includedImages.length === 1 ? '' : 's'}. Calibration needs at least 4; aim for 15–20.`}
          </Alert>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            size="lg"
            icon={solving ? undefined : <ScanLine className="size-4" aria-hidden />}
            loading={solving}
            disabled={runDisabled}
            onClick={() => void runSolve()}
          >
            {solving ? 'Solving camera…' : result ? (stale ? 'Re-solve calibration' : 'Solve again') : 'Run calibration'}
          </Button>
          {solving && (
            <Button variant="secondary" size="lg" onClick={cancelSolve}>
              Cancel
            </Button>
          )}
          <span className="text-xs text-mist-500">
            {targetLabel(workspace.targetSpec)} · {workspace.workingFrame ? `${workspace.workingFrame.width} × ${workspace.workingFrame.height} px working frame` : ''}
          </span>
        </div>
      </Panel>

      {result && (
        <>
          {stale && (
            <Alert
              tone="warning"
              icon={<AlertTriangle className="size-4" />}
              title="This result is out of date"
              action={
                <Button variant="secondary" size="sm" onClick={() => void runSolve()} disabled={runDisabled}>
                  Re-solve now
                </Button>
              }
            >
              The photos, included views, target, model or reference changed after this calibration was solved. The
              values below belong to the previous inputs (fingerprint {currentFingerprint ?? 'unknown'} vs{' '}
              {workspace.currentResultFingerprint ?? 'unknown'}).
            </Alert>
          )}

          <Panel className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-[16rem] flex-1">
                <p className="eyebrow">Calibration result</p>
                <div className="mt-2 max-w-sm">
                  <CalibrationNameField
                    value={result.name}
                    onCommit={(name) => dispatch({ type: 'renameCalibration', calibrationId: result.id, name })}
                    className="h-11 text-base font-semibold"
                  />
                </div>
                <p className="mt-2 text-xs text-mist-500">
                  Solved {new Date(result.createdAt).toLocaleString()} with OpenCV {result.engine.opencvVersion} (
                  {result.engine.variant === 'threaded' ? 'multi-threaded' : 'single-threaded'} WASM) · {targetLabel(result.target)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  icon={<Download className="size-4" aria-hidden />}
                  onClick={() => {
                    downloadText(calibrationJson(result), calibrationFileName(result.name, 'calibration.json'));
                    setExportNote('Calibration JSON downloaded.');
                  }}
                >
                  Export JSON
                </Button>
                <Button
                  variant="secondary"
                  icon={<ClipboardCopy className="size-4" aria-hidden />}
                  onClick={() => {
                    void copyText(calibrationJson(result)).then((ok) =>
                      setExportNote(ok ? 'Calibration JSON copied to clipboard.' : 'Clipboard access was blocked by the browser.'),
                    );
                  }}
                >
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
              <Metric label="Views in solve" value={result.quality.viewsIncluded} unit={result.quality.viewsExcluded > 0 ? `· ${result.quality.viewsExcluded} excluded` : 'views'} hint="15–20 well-spread views recommended." />
              <Metric label="Corners fitted" value={result.quality.totalCorners} unit="points" hint={isCharuco(result.target) ? `${result.quality.viewsIncluded} views; partial boards contribute fewer corners.` : `${result.quality.viewsIncluded} views × ${innerCornerCount(result.target)} corners.`} />
              <Metric label="Distortion model" value={result.model === 'rational' ? '8' : '5'} unit="coefficients" hint={result.model === 'rational' ? 'Rational model (k1…k6, p1, p2).' : 'Standard model (k1, k2, p1, p2, k3).'} />
            </div>
          </Panel>

          <WarningsList result={result} />

          <div className="grid gap-5 xl:grid-cols-2">
            <ViewErrorPanel
              images={workspace.images}
              result={result}
              excludedIds={workspace.excludedIds}
              onToggle={(imageId) => dispatch({ type: 'toggleExcluded', imageId })}
              disabled={solving}
            />
            <IntrinsicsPanel result={result} />
          </div>

          <ExtrinsicsPanel
            result={result}
            images={workspace.images}
            referenceViewId={workspace.referenceViewId ?? result.referenceViewId}
            onSetReference={(imageId) => dispatch({ type: 'setReferenceView', imageId })}
            disabled={solving}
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
