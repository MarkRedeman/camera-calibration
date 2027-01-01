import { describe, expect, test } from '@rstest/core';
import type { PersistedWorkspace, WorkspaceAction } from '@/features/workspace';
import {
  activeCompareCalibration,
  createEmptyWorkspace,
  currentIncludedImages,
  isCurrentResultStale,
  upsertCalibration,
  workspaceReducer,
} from '@/app/workspaceReducer';
import { computeSolveFingerprint } from '@/lib/calibration/fingerprint';
import { makeImage, makeResult } from './helpers';

function reduce(state: PersistedWorkspace, ...actions: WorkspaceAction[]): PersistedWorkspace {
  return actions.reduce(workspaceReducer, state);
}

function addTwo(state: PersistedWorkspace): PersistedWorkspace {
  return reduce(state, {
    type: 'addImages',
    images: [makeImage({ id: 'img-1' }), makeImage({ id: 'img-2', name: 'View 2' })],
    frame: { width: 1280, height: 960, aspect: 4 / 3 },
    mode: 'append',
  });
}

function solved(state: PersistedWorkspace): { state: PersistedWorkspace; result: ReturnType<typeof makeResult> } {
  const result = makeResult();
  const fingerprint = computeSolveFingerprint(state.targetSpec, state.model, currentIncludedImages(state));
  return { state: reduce(state, { type: 'solveSucceeded', result, fingerprint }), result };
}

describe('workspace reducer', () => {
  test('starts on the capture step with a printable 8 x 5, 20 mm default', () => {
    const initial = createEmptyWorkspace();
    expect(initial.step).toBe('capture');
    expect(initial.targetSpec).toMatchObject({ innerCols: 8, innerRows: 5, squareSizeMm: 20 });
    expect(initial.images).toEqual([]);
    expect(initial.images).not.toBe(createEmptyWorkspace().images);
  });

  test('adds images, sets the working frame once and filters duplicates', () => {
    const first = addTwo(createEmptyWorkspace());
    expect(first.images.map((image) => image.id)).toEqual(['img-1', 'img-2']);
    expect(first.workingFrame).toEqual({ width: 1280, height: 960, aspect: 4 / 3 });
    const second = reduce(first, {
      type: 'addImages',
      images: [makeImage({ id: 'img-2' }), makeImage({ id: 'img-3' })],
      frame: { width: 1600, height: 1200, aspect: 4 / 3 },
      mode: 'append',
    });
    expect(second.images.map((image) => image.id)).toEqual(['img-1', 'img-2', 'img-3']);
    expect(second.workingFrame).toEqual(first.workingFrame);
  });

  test('excluding a view changes inputs and makes an existing solve stale', () => {
    const { state } = solved(addTwo(createEmptyWorkspace()));
    expect(isCurrentResultStale(state)).toBe(false);
    const excluded = reduce(state, { type: 'toggleExcluded', imageId: 'img-2' });
    expect(currentIncludedImages(excluded).map((image) => image.id)).toEqual(['img-1']);
    expect(excluded.excludedIds).toEqual(['img-2']);
    expect(isCurrentResultStale(excluded)).toBe(true);
    const restored = reduce(excluded, { type: 'toggleExcluded', imageId: 'img-2' });
    expect(isCurrentResultStale(restored)).toBe(false);
  });

  test('solving stores the result in the library and adds new solves only once per workspace', () => {
    const { state, result } = solved(addTwo(createEmptyWorkspace()));
    expect(state.currentResult?.id).toBe(result.id);
    expect(state.savedCalibrations).toHaveLength(1);
    const resolved = solved(state);
    expect(resolved.state.savedCalibrations).toHaveLength(1);
    expect(resolved.state.currentResult?.id).toBe(result.id);
  });

  test('changing model makes the result stale without destroying it', () => {
    const { state } = solved(addTwo(createEmptyWorkspace()));
    const rational = reduce(state, { type: 'setModel', model: 'rational' });
    expect(rational.currentResult).not.toBeNull();
    expect(isCurrentResultStale(rational)).toBe(true);
  });

  test('changing square size keeps captures but marks the solve stale', () => {
    const { state } = solved(addTwo(createEmptyWorkspace()));
    const resized = reduce(state, { type: 'setTarget', spec: { ...state.targetSpec, squareSizeMm: 25 } });
    expect(resized.images).toHaveLength(2);
    expect(resized.currentResult).not.toBeNull();
    expect(isCurrentResultStale(resized)).toBe(true);
  });

  test('changing geometry clears captures, frame and current result but keeps the library', () => {
    const { state } = solved(addTwo(createEmptyWorkspace()));
    const changed = reduce(state, {
      type: 'setTarget',
      spec: { kind: 'checkerboard', innerCols: 9, innerRows: 6, squareSizeMm: 20 },
    });
    expect(changed.targetSpec).toMatchObject({ kind: 'checkerboard', innerCols: 9, innerRows: 6 });
    expect(changed.images).toEqual([]);
    expect(changed.workingFrame).toBeNull();
    expect(changed.currentResult).toBeNull();
    expect(changed.savedCalibrations).toHaveLength(1);
  });

  test('switching to ChArUco or changing its marker size clears captures, while renaming does not', () => {
    const { state } = solved(addTwo(createEmptyWorkspace()));
    const renamed = reduce(state, { type: 'setTarget', spec: state.targetSpec, name: 'Desk camera target' });
    expect(renamed.images).toHaveLength(2);
    expect(renamed.targetName).toBe('Desk camera target');
    expect(renamed.currentResult?.id).toBe('cal-1');

    const charuco = {
      kind: 'charuco' as const,
      squaresX: 6,
      squaresY: 4,
      squareSizeMm: 30,
      markerSizeMm: 22.5,
      dictionary: 'APRILTAG_36H11' as const,
      legacyPattern: false,
    };
    const switched = reduce(renamed, { type: 'setTarget', spec: charuco });
    expect(switched.targetSpec).toEqual(charuco);
    expect(switched.images).toEqual([]);
    expect(switched.workingFrame).toBeNull();
    expect(switched.currentResult).toBeNull();
    // Library entries survive target changes.
    expect(switched.savedCalibrations).toHaveLength(1);

    const withCharucoCaptures = reduce(switched, {
      type: 'addImages',
      images: [makeImage({ id: 'c1', detection: { corners: [1, 2], ids: [0], cornerCount: 1 } })],
      frame: { width: 1280, height: 960, aspect: 4 / 3 },
      mode: 'append',
    });
    const renamedCharuco = reduce(withCharucoCaptures, {
      type: 'setTarget',
      spec: { ...charuco, markerSizeMm: 20 },
      name: 'Smaller markers',
    });
    // Marker size changes the board image, so captures no longer match.
    expect(renamedCharuco.images).toEqual([]);
    expect(renamedCharuco.targetName).toBe('Smaller markers');
  });

  test('removing the last image clears the frame and current result', () => {
    const { state } = solved(addTwo(createEmptyWorkspace()));
    const one = reduce(state, { type: 'removeImage', imageId: 'img-1' });
    expect(one.images).toHaveLength(1);
    expect(one.workingFrame).not.toBeNull();
    const none = reduce(one, { type: 'removeImage', imageId: 'img-2' });
    expect(none.images).toEqual([]);
    expect(none.workingFrame).toBeNull();
    expect(none.currentResult).toBeNull();
    expect(none.excludedIds).toEqual([]);
  });

  test('reference view is stored on current and saved results and cleared when excluded', () => {
    const base = addTwo(createEmptyWorkspace());
    const withRef = reduce(base, { type: 'setReferenceView', imageId: 'img-2' });
    const result = makeResult({ referenceViewId: withRef.referenceViewId });
    const fingerprint = computeSolveFingerprint(withRef.targetSpec, withRef.model, currentIncludedImages(withRef));
    const solvedState = reduce(withRef, { type: 'solveSucceeded', result, fingerprint });
    expect(solvedState.currentResult?.referenceViewId).toBe('img-2');
    expect(solvedState.savedCalibrations[0]?.referenceViewId).toBe('img-2');
    const excluded = reduce(solvedState, { type: 'toggleExcluded', imageId: 'img-2' });
    expect(excluded.referenceViewId).toBeNull();
  });

  test('renaming updates both current and saved calibration', () => {
    const { state } = solved(addTwo(createEmptyWorkspace()));
    const renamed = reduce(state, { type: 'renameCalibration', calibrationId: 'cal-1', name: '  Front webcam  ' });
    expect(renamed.currentResult?.name).toBe('Front webcam');
    expect(renamed.savedCalibrations[0]?.name).toBe('Front webcam');
    const blank = reduce(renamed, { type: 'renameCalibration', calibrationId: 'cal-1', name: '   ' });
    expect(blank.currentResult?.name).toBe('Untitled calibration');
  });

  test('deleting the current calibration clears it and selected compare fallback', () => {
    const { state } = solved(addTwo(createEmptyWorkspace()));
    const withSecond = upsertCalibration(state.savedCalibrations, makeResult({ id: 'cal-2', name: 'Second' }));
    const both = { ...state, savedCalibrations: withSecond, compareCalibrationId: 'cal-2' };
    expect(activeCompareCalibration(both)?.id).toBe('cal-2');
    const deletedSecond = reduce(both, { type: 'deleteCalibration', calibrationId: 'cal-2' });
    expect(deletedSecond.compareCalibrationId).toBeNull();
    expect(activeCompareCalibration(deletedSecond)?.id).toBe('cal-1');
    const deletedCurrent = reduce(deletedSecond, { type: 'deleteCalibration', calibrationId: 'cal-1' });
    expect(deletedCurrent.currentResult).toBeNull();
    expect(activeCompareCalibration(deletedCurrent)).toBeNull();
  });

  test('compare falls back to the first saved calibration when there is no current result', () => {
    const empty = createEmptyWorkspace();
    const result = makeResult();
    const lib = upsertCalibration(empty.savedCalibrations, result);
    const state = { ...empty, savedCalibrations: lib, compareCalibrationId: 'missing' };
    expect(activeCompareCalibration(state)).toBeNull();
    expect(activeCompareCalibration({ ...state, compareCalibrationId: null })?.id).toBe('cal-1');
  });

  test('reset keeps the current step, target and library, clears photos and solve', () => {
    const { state } = solved(addTwo(createEmptyWorkspace()));
    const renamed = reduce(state, { type: 'setTarget', spec: state.targetSpec, name: 'Kitchen lens' });
    const reset = reduce(renamed, { type: 'resetWorkspace' });
    expect(reset.images).toEqual([]);
    expect(reset.currentResult).toBeNull();
    expect(reset.savedCalibrations).toHaveLength(1);
    expect(reset.targetName).toBe('Kitchen lens');
  });
});
