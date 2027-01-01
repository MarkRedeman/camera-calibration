import type { CalibrationResult } from './calibration';
import type { CapturedImage, WorkingFrame } from './capture';
import type { CalibrationModel } from './engine';
import type { CheckerboardSpec } from './target';

export type StepId = 'target' | 'capture' | 'calibrate' | 'compare';

export interface PersistedWorkspace {
  version: 1;
  step: StepId;
  /** False until the visitor leaves the landing page for the workbench. */
  enteredWorkbench: boolean;
  targetName: string;
  targetSpec: CheckerboardSpec;
  workingFrame: WorkingFrame | null;
  images: CapturedImage[];
  model: CalibrationModel;
  excludedIds: string[];
  currentResult: CalibrationResult | null;
  currentResultFingerprint: string | null;
  savedCalibrations: CalibrationResult[];
  compareCalibrationId: string | null;
  referenceViewId: string | null;
}

export function createEmptyWorkspace(): PersistedWorkspace {
  return {
    version: 1,
    step: 'target',
    enteredWorkbench: false,
    targetName: 'My checkerboard',
    targetSpec: { kind: 'checkerboard', innerCols: 8, innerRows: 5, squareSizeMm: 20 },
    workingFrame: null,
    images: [],
    model: 'standard',
    excludedIds: [],
    currentResult: null,
    currentResultFingerprint: null,
    savedCalibrations: [],
    compareCalibrationId: null,
    referenceViewId: null,
  };
}

export type WorkspaceAction =
  | { type: 'hydrate'; workspace: PersistedWorkspace }
  | { type: 'setStep'; step: StepId }
  | { type: 'enterWorkbench' }
  | { type: 'setTargetMeta'; name?: string; squareSizeMm?: number }
  | { type: 'setTargetGeometry'; innerCols: number; innerRows: number }
  | { type: 'setModel'; model: CalibrationModel }
  | { type: 'addImages'; images: CapturedImage[]; frame: WorkingFrame; mode: 'append' | 'replace' }
  | { type: 'removeImage'; imageId: string }
  | { type: 'clearImages' }
  | { type: 'toggleExcluded'; imageId: string }
  | { type: 'setExcludedIds'; imageIds: string[] }
  | { type: 'solveStarted' }
  | { type: 'solveSucceeded'; result: CalibrationResult; fingerprint: string }
  | { type: 'setReferenceView'; imageId: string | null }
  | { type: 'setCompareCalibration'; calibrationId: string | null }
  | { type: 'renameCalibration'; calibrationId: string; name: string }
  | { type: 'deleteCalibration'; calibrationId: string }
  | { type: 'resetWorkspace' };
