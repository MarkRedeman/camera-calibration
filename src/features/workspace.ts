import type { CalibrationResult } from './calibrate/calibration';
import type { CapturedImage, WorkingFrame } from './capture/capture';
import type { CalibrationModel } from './engine';
import type { SheetOptions, TargetSpec } from './targets/target';
import { DEFAULT_SHEET_OPTIONS } from './targets/boardSettings';

export type StepId = 'sheet' | 'capture' | 'calibrate' | 'compare';

export interface PersistedWorkspace {
  version: 1;
  step: StepId;
  targetName: string;
  targetSpec: TargetSpec;
  sheetOptions: SheetOptions;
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
    step: 'sheet',
    targetName: 'My checkerboard',
    sheetOptions: DEFAULT_SHEET_OPTIONS,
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
  | { type: 'setTarget'; spec: TargetSpec; name?: string; options?: SheetOptions }
  | { type: 'setSheetOptions'; options: SheetOptions }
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
