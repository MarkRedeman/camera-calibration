import { expect, test, rs } from '@rstest/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CalibrationResult } from '@/features/calibrate/calibration';
import { CodeExamples } from '@/features/compare/CodeExamples';
import { computeExtrinsicPose } from '@/lib/calibration/math';
import { hasPinnedReference } from '@/lib/calibration/snippets';
import { makeResult, makeView } from './helpers';

const FX = 987.5;
const PINNED_RVEC: [number, number, number] = [0, 0, 0];
const PINNED_TVEC: [number, number, number] = [25, -10, 500];

function makeFixture(overrides: Partial<CalibrationResult> = {}): CalibrationResult {
  const pose = computeExtrinsicPose(PINNED_RVEC, PINNED_TVEC);
  const pinnedView = makeView('img-2', {
    rvec: PINNED_RVEC,
    tvec: PINNED_TVEC,
    rotation: pose.boardInCamera.rotation,
    cameraCenter: pose.cameraInBoard.center,
  });
  const views = [makeView('img-1'), pinnedView];
  return makeResult({
    name: 'Desk camera',
    cameraMatrix: [FX, 0, 640, 0, 981.25, 480, 0, 0, 1],
    cameraMatrixRows: [
      [FX, 0, 640],
      [0, 981.25, 480],
      [0, 0, 1],
    ],
    distortionCoefficients: [-0.21, 0.045, 0.0012, -0.0008, 0],
    distortionModel: 'standard',
    model: 'standard',
    views,
    allImageIds: views.map((view) => view.imageId),
    referenceViewId: 'img-2',
    ...overrides,
  });
}

function withClipboard<T>(writeText: (text: string) => Promise<void>, fn: () => Promise<T>): Promise<T> {
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  return fn().finally(() => {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else delete (navigator as { clipboard?: unknown }).clipboard;
  });
}

test('renders Python undistort code by default and switches language tabs', async () => {
  const user = userEvent.setup();
  const calibration = makeFixture();
  expect(hasPinnedReference(calibration)).toBe(true);
  render(<CodeExamples calibration={calibration} alpha={0.35} />);

  expect(screen.getByRole('heading', { level: 3, name: 'Use this calibration in your code' }).textContent).toBe(
    'Use this calibration in your code',
  );
  expect(screen.getByRole('radio', { name: 'Undistort an image' }).getAttribute('aria-checked')).toBe('true');

  const python = screen.getByLabelText('Python undistortion code example');
  expect(python.textContent).toContain('cv2.undistort');
  expect(python.textContent).toContain('987.5');
  expect(python.textContent).toContain('ALPHA = 0.35');

  await user.click(screen.getByRole('tab', { name: 'TypeScript · OpenCV.js' }));
  const typescript = screen.getByLabelText('TypeScript undistortion code example');
  expect(typescript.textContent).toContain('cv.undistort');
  expect(typescript.textContent).not.toContain('cv2.undistort');

  await user.click(screen.getByRole('tab', { name: 'C++ · OpenCV' }));
  const cpp = screen.getByLabelText('C++ undistortion code example');
  expect(cpp.textContent).toContain('cv::undistort');
  expect(cpp.textContent).toContain('987.5');
});

test('syntax highlights the generated code for each language', async () => {
  const user = userEvent.setup();
  render(<CodeExamples calibration={makeFixture()} alpha={0.35} />);

  const python = screen.getByLabelText('Python undistortion code example');
  expect(python.querySelector('.token.keyword')?.textContent).toBe('import');
  expect(python.querySelector('.token.comment')).toBeTruthy();
  expect(python.querySelector('.token.string')).toBeTruthy();
  expect(python.querySelector('.token.number')).toBeTruthy();

  await user.click(screen.getByRole('tab', { name: 'TypeScript · OpenCV.js' }));
  const typescript = screen.getByLabelText('TypeScript undistortion code example');
  expect(typescript.querySelectorAll('.token.keyword').length).toBeGreaterThan(0);
  expect(typescript.querySelector('.token.comment')).toBeTruthy();

  await user.click(screen.getByRole('tab', { name: 'C++ · OpenCV' }));
  const cpp = screen.getByLabelText('C++ undistortion code example');
  expect(cpp.querySelectorAll('.token.keyword').length).toBeGreaterThan(0);
  expect(cpp.querySelector('.token.comment')).toBeTruthy();
});

test('disables the pose task without a pinned reference and keeps showing undistortion', async () => {
  const user = userEvent.setup();
  const calibration = makeFixture({ referenceViewId: null });
  expect(hasPinnedReference(calibration)).toBe(false);
  render(<CodeExamples calibration={calibration} alpha={0.35} />);

  const pose = screen.getByRole('radio', { name: 'Pinned camera pose' }) as HTMLButtonElement;
  expect(pose.disabled).toBe(true);
  expect(pose.getAttribute('aria-checked')).toBe('false');
  expect(screen.getByText('Pin a view in Calibrate to unlock the pinned pose example.').textContent).toBe(
    'Pin a view in Calibrate to unlock the pinned pose example.',
  );

  await user.click(pose);
  expect(pose.getAttribute('aria-checked')).toBe('false');
  expect(screen.getByLabelText('Python undistortion code example').textContent).toContain('cv2.undistort');
  expect(screen.queryByLabelText('Python pinned pose code example')).toBeNull();
});

test('shows pinned pose code and keeps the pose task across language switches', async () => {
  const user = userEvent.setup();
  const calibration = makeFixture();
  render(<CodeExamples calibration={calibration} alpha={0.35} />);

  const pose = screen.getByRole('radio', { name: 'Pinned camera pose' }) as HTMLButtonElement;
  expect(pose.disabled).toBe(false);
  expect(screen.getByText('Uses View 02 as the world frame.').textContent).toBe('Uses View 02 as the world frame.');

  await user.click(pose);
  expect(pose.getAttribute('aria-checked')).toBe('true');
  const pythonPose = screen.getByLabelText('Python pinned pose code example');
  expect(pythonPose.textContent).toContain('projectPoints');
  expect(pythonPose.textContent).toContain('Rodrigues');
  expect(pythonPose.textContent).toContain('view 2 of 2');
  expect(pythonPose.textContent).toContain('C = np.array([-25, 10, -500]');

  await user.click(screen.getByRole('tab', { name: 'TypeScript · OpenCV.js' }));
  expect(screen.getByRole('radio', { name: 'Pinned camera pose' }).getAttribute('aria-checked')).toBe('true');
  const tsPose = screen.getByLabelText('TypeScript pinned pose code example');
  expect(tsPose.textContent).toContain('projectPoints');
  expect(tsPose.textContent).toContain('view 2 of 2');
  expect(tsPose.textContent).toContain('[-25, 10, -500]');
});

test('falls back to undistortion when switching to a calibration without a pinned view', async () => {
  const user = userEvent.setup();
  const pinned = makeFixture();
  const unpinned = makeFixture({ id: 'cal-2', referenceViewId: null });
  const { rerender } = render(<CodeExamples calibration={pinned} alpha={0.35} />);

  await user.click(screen.getByRole('radio', { name: 'Pinned camera pose' }));
  expect(screen.getByLabelText('Python pinned pose code example').textContent).toContain('projectPoints');

  rerender(<CodeExamples calibration={unpinned} alpha={0.35} />);
  const pose = screen.getByRole('radio', { name: 'Pinned camera pose' }) as HTMLButtonElement;
  expect(pose.disabled).toBe(true);
  expect(pose.getAttribute('aria-checked')).toBe('false');
  expect(screen.getByRole('radio', { name: 'Undistort an image' }).getAttribute('aria-checked')).toBe('true');
  const code = screen.getByLabelText('Python undistortion code example');
  expect(code.textContent).toContain('cv2.undistort');
  expect(code.textContent).not.toContain('projectPoints');
});

test('updates the embedded alpha when the field of view changes', () => {
  const calibration = makeFixture();
  const { rerender } = render(<CodeExamples calibration={calibration} alpha={0.35} />);
  expect(screen.getByLabelText('Python undistortion code example').textContent).toContain('ALPHA = 0.35');

  rerender(<CodeExamples calibration={calibration} alpha={0.5} />);
  const code = screen.getByLabelText('Python undistortion code example');
  expect(code.textContent).toContain('ALPHA = 0.5');
  expect(code.textContent).not.toContain('0.35');
});

test('copy button writes the displayed code and announces confirmation', async () => {
  const user = userEvent.setup();
  const writeText = rs.fn(async (_text: string) => {});
  const calibration = makeFixture();

  await withClipboard(writeText, async () => {
    render(<CodeExamples calibration={calibration} alpha={0.35} />);
    const code = screen.getByLabelText('Python undistortion code example').textContent ?? '';
    const button = screen.getByRole('button', { name: 'Copy code example' });
    await user.click(button);

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(code);
    expect((await screen.findByText('Code copied to clipboard.')).textContent).toBe('Code copied to clipboard.');
    expect(button.textContent).toContain('Copied');

    await user.click(screen.getByRole('tab', { name: 'TypeScript · OpenCV.js' }));
    expect(screen.queryByText('Code copied to clipboard.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy code example' }).textContent).toContain('Copy');
  });
});

test('copy button reports failure when clipboard access is blocked', async () => {
  const user = userEvent.setup();
  const writeText = rs.fn(async (_text: string) => {
    throw new Error('Clipboard blocked');
  });

  await withClipboard(writeText, async () => {
    render(<CodeExamples calibration={makeFixture()} alpha={0.35} />);
    const button = screen.getByRole('button', { name: 'Copy code example' });
    await user.click(button);

    expect((await screen.findByText('Copy failed — select the code instead.')).textContent).toBe(
      'Copy failed — select the code instead.',
    );
    expect(button.textContent).toContain('Copy');
    expect(button.textContent).not.toContain('Copied');
  });
});

test('download button saves the snippet with the language file name and MIME type', async () => {
  const user = userEvent.setup();
  const blobs: Blob[] = [];
  const clicked: Array<{ download: string; href: string }> = [];
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  const originalClick = HTMLAnchorElement.prototype.click;

  URL.createObjectURL = ((blob: Blob) => {
    blobs.push(blob);
    return `blob:snippet-${blobs.length}`;
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;
  HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
    clicked.push({ download: this.download, href: this.href });
  };

  try {
    render(<CodeExamples calibration={makeFixture()} alpha={0.35} />);

    await user.click(screen.getByRole('button', { name: 'Download code example' }));
    expect(clicked.at(-1)).toEqual({ download: 'desk-camera-undistort.py', href: 'blob:snippet-1' });
    expect(blobs[0]?.type).toBe('text/x-python');

    await user.click(screen.getByRole('tab', { name: 'C++ · OpenCV' }));
    await user.click(screen.getByRole('button', { name: 'Download code example' }));
    expect(clicked.at(-1)).toEqual({ download: 'desk-camera-undistort.cpp', href: 'blob:snippet-2' });
    expect(blobs[1]?.type).toBe('text/x-c++src');

    await user.click(screen.getByRole('radio', { name: 'Pinned camera pose' }));
    await user.click(screen.getByRole('button', { name: 'Download code example' }));
    expect(clicked.at(-1)?.download).toBe('desk-camera-pose.cpp');
  } finally {
    HTMLAnchorElement.prototype.click = originalClick;
    if (originalCreate) URL.createObjectURL = originalCreate;
    else delete (URL as { createObjectURL?: unknown }).createObjectURL;
    if (originalRevoke) URL.revokeObjectURL = originalRevoke;
    // Leave a no-op in place so the 4 s revoke timer scheduled by downloadBlob cannot throw.
    else URL.revokeObjectURL = (() => {}) as typeof URL.revokeObjectURL;
  }
});
