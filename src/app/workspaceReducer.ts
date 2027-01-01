import type { CapturedImage } from '@/features/capture/capture';
import type { CalibrationResult } from '@/features/calibrate/calibration';
import {
  createEmptyWorkspace,
  type PersistedWorkspace,
  type StepId,
  type WorkspaceAction,
} from '@/features/workspace';
import { computeSolveFingerprint } from '@/lib/calibration/fingerprint';
import { targetsShareDetections } from '@/features/targets/target';

export function currentIncludedImages(workspace: PersistedWorkspace): CapturedImage[] {
  const excluded = new Set(workspace.excludedIds);
  return workspace.images.filter((image) => !excluded.has(image.id));
}

export function isCurrentResultStale(workspace: PersistedWorkspace): boolean {
  if (!workspace.currentResult || !workspace.workingFrame) return false;
  const fingerprint = computeSolveFingerprint(
    workspace.targetSpec,
    workspace.model,
    currentIncludedImages(workspace),
  );
  return fingerprint !== workspace.currentResultFingerprint;
}

export function activeCompareCalibration(workspace: PersistedWorkspace): CalibrationResult | null {
  if (workspace.compareCalibrationId) {
    return workspace.savedCalibrations.find((item) => item.id === workspace.compareCalibrationId) ?? null;
  }
  return workspace.currentResult ?? workspace.savedCalibrations[0] ?? null;
}

export function upsertCalibration(list: readonly CalibrationResult[], result: CalibrationResult): CalibrationResult[] {
  const index = list.findIndex((item) => item.id === result.id);
  if (index === -1) return [result, ...list];
  const next = [...list];
  next[index] = result;
  return next;
}

export function workspaceReducer(state: PersistedWorkspace, action: WorkspaceAction): PersistedWorkspace {
  switch (action.type) {
    case 'hydrate':
      return action.workspace;
    case 'setStep':
      return { ...state, step: action.step };
    case 'setSheetOptions':
      return { ...state, sheetOptions: action.options };
    case 'setTarget': {
      const targetChanged = action.spec !== state.targetSpec;
      const geometryChanged = targetChanged && !targetsShareDetections(state.targetSpec, action.spec);
      const next: PersistedWorkspace = {
        ...state,
        targetSpec: action.spec,
        sheetOptions: action.options ?? state.sheetOptions,
        targetName: action.name !== undefined ? action.name : state.targetName,
      };
      if (!geometryChanged) return next;
      return {
        ...next,
        images: [],
        workingFrame: null,
        excludedIds: [],
        currentResult: null,
        currentResultFingerprint: null,
        referenceViewId: null,
      };
    }
    case 'setModel':
      return { ...state, model: action.model };
    case 'addImages': {
      if (action.images.length === 0) return state;
      if (action.mode === 'replace') {
        return {
          ...state,
          images: action.images,
          workingFrame: action.frame,
          excludedIds: [],
          currentResult: null,
          currentResultFingerprint: null,
          referenceViewId: null,
          step: state.step === 'calibrate' || state.step === 'compare' ? 'capture' : state.step,
        };
      }
      const existing = new Set(state.images.map((image) => image.id));
      const added = action.images.filter((image) => !existing.has(image.id));
      const nextImages = [...state.images, ...added];
      const nextExcluded = state.excludedIds.filter((id) => nextImages.some((image) => image.id === id));
      return {
        ...state,
        images: nextImages,
        workingFrame: state.workingFrame ?? action.frame,
        excludedIds: nextExcluded,
      };
    }
    case 'removeImage': {
      const images = state.images.filter((image) => image.id !== action.imageId);
      const next: PersistedWorkspace = {
        ...state,
        images,
        excludedIds: state.excludedIds.filter((id) => id !== action.imageId),
        referenceViewId: state.referenceViewId === action.imageId ? null : state.referenceViewId,
      };
      if (images.length === 0) {
        next.workingFrame = null;
        next.currentResult = null;
        next.currentResultFingerprint = null;
      }
      return next;
    }
    case 'clearImages':
      return {
        ...state,
        images: [],
        workingFrame: null,
        excludedIds: [],
        currentResult: null,
        currentResultFingerprint: null,
        referenceViewId: null,
      };
    case 'toggleExcluded': {
      const exists = state.excludedIds.includes(action.imageId);
      const nextExcluded = exists
        ? state.excludedIds.filter((id) => id !== action.imageId)
        : [...state.excludedIds, action.imageId];
      return {
        ...state,
        excludedIds: nextExcluded,
        referenceViewId: state.referenceViewId === action.imageId ? null : state.referenceViewId,
      };
    }
    case 'setExcludedIds':
      return {
        ...state,
        excludedIds: action.imageIds.filter((id) => state.images.some((image) => image.id === id)),
      };
    case 'solveStarted':
      return state;
    case 'solveSucceeded': {
      const result = action.result;
      return {
        ...state,
        currentResult: result,
        currentResultFingerprint: action.fingerprint,
        savedCalibrations: upsertCalibration(state.savedCalibrations, result),
        compareCalibrationId: null,
        referenceViewId:
          state.referenceViewId && result.views.some((view) => view.imageId === state.referenceViewId)
            ? state.referenceViewId
            : null,
      };
    }
    case 'setReferenceView': {
      const referenceViewId = action.imageId;
      return {
        ...state,
        referenceViewId,
        currentResult: state.currentResult ? { ...state.currentResult, referenceViewId } : null,
        savedCalibrations: state.savedCalibrations.map((item) =>
          state.currentResult && item.id === state.currentResult.id
            ? { ...item, referenceViewId }
            : item,
        ),
      };
    }
    case 'setCompareCalibration':
      return { ...state, compareCalibrationId: action.calibrationId };
    case 'renameCalibration': {
      const name = action.name.trim() || 'Untitled calibration';
      return {
        ...state,
        savedCalibrations: state.savedCalibrations.map((item) =>
          item.id === action.calibrationId ? { ...item, name } : item,
        ),
        currentResult:
          state.currentResult?.id === action.calibrationId ? { ...state.currentResult, name } : state.currentResult,
      };
    }
    case 'deleteCalibration': {
      const savedCalibrations = state.savedCalibrations.filter((item) => item.id !== action.calibrationId);
      const deletingCurrent = state.currentResult?.id === action.calibrationId;
      return {
        ...state,
        savedCalibrations,
        compareCalibrationId:
          state.compareCalibrationId === action.calibrationId ? null : state.compareCalibrationId,
        currentResult: deletingCurrent ? null : state.currentResult,
        currentResultFingerprint: deletingCurrent ? null : state.currentResultFingerprint,
      };
    }
    case 'resetWorkspace':
      return {
        ...createEmptyWorkspace(),
        step: state.step,
        targetName: state.targetName,
        targetSpec: state.targetSpec,
        sheetOptions: state.sheetOptions,
        savedCalibrations: state.savedCalibrations,
      };
    default:
      return state;
  }
}

export function isStepId(value: string): value is StepId {
  return value === 'sheet' || value === 'capture' || value === 'calibrate' || value === 'compare';
}

export { createEmptyWorkspace };
