import { useCallback, useRef, useState } from 'react';
import type { CalibrationResult } from '@/features/calibrate/calibration';
import type { PersistedWorkspace, WorkspaceAction } from '@/features/workspace';
import { solveWorkspace } from '@/lib/calibration/service';
import { copyText } from '@/lib/images';
import { errorMessage } from '@/lib/errors';
import { downloadText } from '@/lib/download';
import { calibrationFileName, calibrationJson } from '@/lib/calibration/export';
import type { UseVisionEngineResult } from '@/lib/opencv/useVisionEngine';

export function useSolveCalibration({
  workspace,
  dispatch,
  engine,
}: {
  workspace: PersistedWorkspace;
  dispatch: (action: WorkspaceAction) => void;
  engine: UseVisionEngineResult;
}) {
  const [solving, setSolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attemptRef = useRef(0);

  const runSolve = useCallback(async () => {
    if (solving) return;
    if (engine.state.status !== 'ready') {
      setError('The OpenCV engine is not ready yet. Wait for it to finish loading, then try again.');
      return;
    }
    const attempt = ++attemptRef.current;
    setSolving(true);
    setError(null);
    try {
      const outcome = await solveWorkspace(engine.client, workspace, engine.state.info);
      if (attempt !== attemptRef.current) return;
      dispatch({ type: 'solveSucceeded', result: outcome.result, fingerprint: outcome.fingerprint });
    } catch (solveError) {
      if (attempt !== attemptRef.current) return;
      setError(errorMessage(solveError, 'Calibration failed unexpectedly.'));
    } finally {
      if (attempt === attemptRef.current) setSolving(false);
    }
  }, [dispatch, engine.client, engine.state, solving, workspace]);

  const cancelSolve = useCallback(() => {
    attemptRef.current += 1;
    setSolving(false);
    setError('Calibration cancelled. The engine is restarting; try again in a moment.');
    engine.client.cancelPendingWork();
    engine.retry();
  }, [engine]);

  return { solving, error, setError, runSolve, cancelSolve };
}

export function useCalibrationExport(result: CalibrationResult | null) {
  const [exportNote, setExportNote] = useState<string | null>(null);

  const clearExportNote = useCallback(() => setExportNote(null), []);

  const downloadJson = () => {
    if (!result) return;
    downloadText(calibrationJson(result), calibrationFileName(result.name, 'calibration.json'));
    setExportNote('Calibration JSON downloaded.');
  };

  const copyJson = () => {
    if (!result) return;
    void copyText(calibrationJson(result)).then((ok) =>
      setExportNote(
        ok ? 'Calibration JSON copied to clipboard.' : 'Clipboard access was blocked by the browser.',
      ),
    );
  };

  return { exportNote, clearExportNote, downloadJson, copyJson };
}
