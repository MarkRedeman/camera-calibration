import { useCallback, useMemo, useState } from 'react';
import type { SheetOptions, TargetSpec } from '@/features/targets/target';
import type { RenderedPreview } from './useCharucoSheetPreview';
export { useCharucoSheetPreview, type RenderedPreview } from './useCharucoSheetPreview';
import {
  CHARUCO_STL_MARKER_RATIO,
  isCharuco,
  isCharucoStlAligned,
  isCheckerboard,
  targetsShareDetections,
} from '@/features/targets/target';
import type { PersistedWorkspace, WorkspaceAction } from '@/features/workspace';
import {
  buildCharucoSheetGeometry,
  buildSheetGeometry,
  type SheetGeometry,
  type StlSheetOptions,
} from '@/lib/sheets/geometry';
import {
  generateSheetPdf,
  pdfFileName,
  type PdfSheetOptions,
} from '@/lib/sheets/pdf';
import { generateSheetStl, stlFileName, type StlPart } from '@/lib/sheets/stl';
import { generatePrusaSlicer3mf, prusaSlicer3mfFileName } from '@/lib/sheets/prusa3mf';
import { downloadBytes } from '@/lib/download';
import { errorMessage } from '@/lib/errors';
import type { UseVisionEngineResult } from '@/lib/opencv/useVisionEngine';

export type PrintMode = SheetOptions['printMode'];

export interface PendingChange extends Partial<SheetOptions> {
  spec: TargetSpec;
  name?: string;
}

function saveFile(bytes: Uint8Array, filename: string, mime: string, action: () => void) {
  downloadBytes(bytes, filename, mime);
  action();
}

export function useTargetGeometry({
  spec,
  stlOptions,
  activePreview,
  previewError,
  engineStatus,
}: {
  spec: TargetSpec;
  stlOptions: StlSheetOptions;
  activePreview: RenderedPreview | null;
  previewError: string | null;
  engineStatus: UseVisionEngineResult['state']['status'];
}) {
  const charuco = isCharuco(spec);
  const effectiveStlOptions: StlSheetOptions = charuco ? { ...stlOptions, invertParity: false } : stlOptions;

  const geometry: SheetGeometry | null = useMemo(() => {
    if (isCheckerboard(spec)) return buildSheetGeometry(spec, stlOptions);
    if (!isCharucoStlAligned(spec) || !activePreview) return null;
    try {
      return buildCharucoSheetGeometry(spec, { ...stlOptions, invertParity: false }, activePreview.pattern);
    } catch {
      return null;
    }
  }, [activePreview, spec, stlOptions]);

  let stlUnavailableReason: string | null = null;
  if (charuco && !geometry) {
    if (!isCharucoStlAligned(spec)) {
      stlUnavailableReason = `STL output for ChArUco needs markers at ${Math.round(CHARUCO_STL_MARKER_RATIO * 100)}% of the square size (${(spec.squareSizeMm * CHARUCO_STL_MARKER_RATIO).toFixed(2)} mm for ${spec.squareSizeMm} mm squares). PDF output works at any valid marker size.`;
    } else if (previewError) {
      stlUnavailableReason = previewError;
    } else if (engineStatus === 'error') {
      stlUnavailableReason = 'The OpenCV engine failed to load, so the ChArUco board cannot be rendered.';
    } else {
      stlUnavailableReason = 'Rendering the ChArUco pattern…';
    }
  }

  return { geometry, effectiveStlOptions, stlUnavailableReason };
}

export function useTargetChangeRequest({
  workspace,
  dispatch,
  clearDownloadFeedback,
}: {
  workspace: PersistedWorkspace;
  dispatch: (action: WorkspaceAction) => void;
  clearDownloadFeedback: () => void;
}) {
  const [pendingChange, setPendingChange] = useState<PendingChange | null>(null);
  const spec = workspace.targetSpec;
  const imagesExist = workspace.images.length > 0;

  const commitChange = useCallback(
    (change: PendingChange) => {
      const current = workspace.sheetOptions;
      dispatch({
        type: 'setTarget', spec: change.spec,
        name: change.name ?? (isCharuco(change.spec) ? 'My ChArUco board' : 'My checkerboard'),
        options: {
          pdf: change.pdf ?? current.pdf,
          stl: change.stl ?? current.stl,
          bedId: change.bedId ?? current.bedId,
          printMode: change.printMode ?? current.printMode,
        },
      });
      clearDownloadFeedback();
    },
    [workspace.sheetOptions, clearDownloadFeedback, dispatch],
  );

  const requestChange = useCallback(
    (next: TargetSpec, extras: Omit<PendingChange, 'spec'> = {}) => {
      // Boards can share detections while using different printers or print settings.
      if (imagesExist && !targetsShareDetections(spec, next)) {
        setPendingChange({ ...extras, spec: next });
        return;
      }
      commitChange({ ...extras, spec: next });
    },
    [commitChange, imagesExist, spec],
  );

  const confirmPending = useCallback(() => {
    if (pendingChange) commitChange(pendingChange);
    setPendingChange(null);
  }, [commitChange, pendingChange]);

  const cancelPending = useCallback(() => setPendingChange(null), []);

  return { pendingChange, requestChange, confirmPending, cancelPending };
}

export function useTargetDownloads({
  spec,
  pdfOptions,
  geometry,
  stlUnavailableReason,
  engine,
}: {
  spec: TargetSpec;
  pdfOptions: PdfSheetOptions;
  geometry: SheetGeometry | null;
  stlUnavailableReason: string | null;
  engine: UseVisionEngineResult;
}) {
  const [busy, setBusy] = useState<'pdf' | StlPart | '3mf' | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const charuco = isCharuco(spec);

  const clearDownloadFeedback = useCallback(() => {
    setDownloadNote(null);
    setDownloadError(null);
  }, []);

  const downloadPdf = async () => {
    setDownloadError(null);
    setDownloadNote(null);
    setBusy('pdf');
    try {
      let patternPng: Uint8Array | undefined;
      if (isCharuco(spec)) {
        if (engine.state.status !== 'ready') {
          throw new Error('The OpenCV engine is still starting. Try again in a moment.');
        }
        const rendered = await engine.client.renderCharucoSheet({ target: spec, pixelsPerSquare: 256 });
        patternPng = new Uint8Array(await rendered.blob.arrayBuffer());
      }
      const bytes = await generateSheetPdf(spec, pdfOptions, patternPng);
      saveFile(bytes, pdfFileName(spec, pdfOptions), 'application/pdf', () =>
        setDownloadNote('PDF sheet generated. Print it at 100% / Actual size and measure the 100 mm ruler.'),
      );
    } catch (error) {
      setDownloadError(errorMessage(error, 'The PDF could not be generated.'));
    } finally {
      setBusy(null);
    }
  };

  const downloadStl = (part: StlPart) => {
    setDownloadError(null);
    setDownloadNote(null);
    if (!geometry) {
      setDownloadError(stlUnavailableReason ?? 'STL output is unavailable for this pattern.');
      return;
    }
    setBusy(part);
    try {
      const bytes = generateSheetStl(geometry, part);
      const labels: Record<StlPart, string> = charuco
        ? {
            combined: 'Combined STL generated: substrate and raised ChArUco pattern in one file.',
            base: 'Substrate STL generated (light base / quiet border).',
            pads: 'Raised-pattern STL generated (black squares and AprilTag markers).',
          }
        : {
            combined: 'Combined STL generated: substrate and raised squares in one file.',
            base: 'Substrate STL generated (light squares / quiet border).',
            pads: 'Raised-squares STL generated (contrasting pads).',
          };
      saveFile(bytes, stlFileName(spec, part), 'model/stl', () => setDownloadNote(labels[part]));
    } catch (error) {
      setDownloadError(errorMessage(error, 'The STL could not be generated.'));
    } finally {
      setBusy(null);
    }
  };

  const downloadPrusa3mf = () => {
    setDownloadError(null);
    setDownloadNote(null);
    if (!geometry) {
      setDownloadError(stlUnavailableReason ?? '3D output is unavailable for this pattern.');
      return;
    }
    setBusy('3mf');
    try {
      const bytes = generatePrusaSlicer3mf(geometry);
      saveFile(bytes, prusaSlicer3mfFileName(spec), 'model/3mf', () =>
        setDownloadNote('PrusaSlicer 3MF generated: base = extruder 1, raised pattern = extruder 2.'),
      );
    } catch (error) {
      setDownloadError(errorMessage(error, 'The PrusaSlicer 3MF could not be generated.'));
    } finally {
      setBusy(null);
    }
  };

  return {
    busy,
    downloadNote,
    downloadError,
    clearDownloadFeedback,
    downloadPdf,
    downloadStl,
    downloadPrusa3mf,
  };
}
