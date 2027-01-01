import { expect, test } from '@rstest/playwright';
import { fileURLToPath } from 'node:url';

const DEMO_TEST_PHOTO = fileURLToPath(new URL('../../public/demo/test-scene.jpg', import.meta.url));

test('calibrates the demo set, compares straight lines, exports and persists', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  await page.getByRole('button', { name: 'Start camera calibration' }).click();
  await expect(page.getByRole('heading', { name: /choose a calibration sheet/i })).toBeVisible();

  await expect(page.getByText('Fits page')).toBeVisible();
  await page.getByRole('radio', { name: /3D · Printer/ }).click();
  await expect(page.getByText('Fits bed')).toBeVisible();
  await page.getByRole('radio', { name: /2D · Paper/ }).click();

  await page.getByRole('button', { name: 'Continue to capture' }).click();
  const targetCard = page.getByTestId('capture-target');
  await expect(targetCard).toContainText('8 × 5 inner corners');
  await expect(targetCard).toContainText('20 mm squares');
  await page.getByRole('button', { name: 'Load 18 demo photos' }).click();
  await expect(page.getByText('18 photos')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('Photo review').or(page.getByText('Live camera'))).toBeVisible();

  // Sheet setup is a step. Only destructive changes require confirmation.
  await page.getByRole('button', { name: 'Change sheet' }).click();
  await expect(page.getByRole('heading', { name: /choose a calibration sheet/i })).toBeVisible();
  await page.getByRole('radio', { name: /ChArUco · AprilTag 36h11/ }).click();
  await expect(page.getByRole('heading', { name: 'Change the calibration sheet?' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'Change the calibration sheet?' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Continue to capture' }).click();
  await expect(page.getByRole('heading', { name: /choose a calibration sheet/i })).toHaveCount(0);

  await page.getByRole('button', { name: 'Continue to calibration' }).click();
  const photos = page.getByRole('group', { name: 'All calibration photos' });
  await expect(photos.getByRole('img')).toHaveCount(18);
  await photos.getByRole('button').last().click();
  await expect(page.getByText(/18 \/ 18 ·/)).toBeVisible();
  await page.getByRole('button', { name: 'Coverage', exact: true }).click();
  await expect(page.getByText('Corners from 18 photos')).toBeVisible();
  await page.getByRole('button', { name: 'Next photo' }).click();
  await expect(page.getByText(/1 \/ 18 ·/)).toBeVisible();
  await page.getByRole('button', { name: 'All photos' }).click();
  await page.getByRole('button', { name: /^Run calibration/ }).click();
  const rms = page.getByTestId('metric-rms');
  await expect(rms).toBeVisible({ timeout: 60_000 });
  const rmsText = await rms.innerText();
  const rmsValue = Number(/([0-9]+\.[0-9]+)/.exec(rmsText)?.[1]);
  expect(rmsValue).toBeGreaterThan(0.02);
  expect(rmsValue).toBeLessThan(0.6);
  await expect(page.getByText('No quality warnings')).toBeVisible();
  // Extrinsics table: 18 demo views, one row each.
  await expect(page.locator('table tbody tr')).toHaveCount(18);
  await expect(page.getByText('Where the board was in each photo')).toBeVisible();

  await page.getByRole('button', { name: 'Pin view as world reference' }).first().click();
  await expect(page.getByText('Pinned reference · camera in board frame')).toBeVisible();
  await page.getByRole('button', { name: 'Compare before & after' }).last().click();

  const canvas = page.locator('canvas[aria-label="Undistorted comparison image"]');
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual([1280, 960]);

  const reveal = page.getByRole('slider', { name: 'Reveal original or corrected image' });
  await reveal.press('ArrowLeft');
  await expect(reveal).toHaveValue('49');
  await page.getByRole('radio', { name: 'Side by side' }).click();
  await expect(reveal).toHaveCount(0);
  await expect(canvas).toBeVisible();
  await page.getByRole('tab', { name: 'Test photo' }).click();
  await page.locator('input[type=file]').setInputFiles(DEMO_TEST_PHOTO);
  await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual([1280, 960]);
  await expect(page.getByText('Still image', { exact: true })).toBeVisible();
  await expect(page.getByText(/Could not show the corrected/)).toHaveCount(0);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download undistorted' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('test-scene-undistorted.png');

  // Code examples panel follows the Compare controls and reflects language, task and alpha.
  await expect(page.getByRole('heading', { name: 'Use this calibration in your code' })).toBeVisible();
  const pythonUndistort = page.locator('pre[aria-label="Python undistortion code example"]');
  await expect(pythonUndistort).toBeVisible();
  await expect(pythonUndistort).toContainText('import cv2');
  await expect(pythonUndistort).toContainText('cv2.undistort');
  await expect(pythonUndistort.locator('.token.keyword').first()).toHaveText('import');
  await expect(pythonUndistort.locator('.token.comment').first()).toBeVisible();

  await page.getByRole('tab', { name: 'TypeScript · OpenCV.js' }).click();
  await expect(page.locator('pre[aria-label="TypeScript undistortion code example"]')).toContainText('cv.undistort');
  await page.getByRole('tab', { name: 'C++ · OpenCV' }).click();
  await expect(page.locator('pre[aria-label="C++ undistortion code example"]')).toContainText('cv::undistort');

  await page.getByRole('radio', { name: 'Pinned camera pose' }).click();
  await expect(page.locator('pre[aria-label="C++ pinned pose code example"]')).toContainText('projectPoints');
  await page.getByRole('tab', { name: 'Python · OpenCV' }).click();
  const pythonPose = page.locator('pre[aria-label="Python pinned pose code example"]');
  await expect(pythonPose).toContainText('projectPoints');
  await expect(pythonPose).toContainText('Rodrigues');

  await page.getByRole('radio', { name: 'Undistort an image' }).click();
  const codeDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download code example' }).click();
  const codeDownload = await codeDownloadPromise;
  expect(codeDownload.suggestedFilename()).toContain('undistort.py');

  // The solution and photos survive a reload via IndexedDB; a refresh shows
  // the welcome page first, then reopens the workbench where it left off.
  await page.reload();
  await page.getByRole('button', { name: 'Start camera calibration' }).click();
  await expect(page.getByRole('heading', { name: /compare the correction/i })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: /Library/ })).toContainText('1');
  await expect(canvas).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: /Library/ }).click();
  await expect(page.getByRole('heading', { name: 'Calibration library' })).toBeVisible();
  await expect(page.getByText('Current calibration', { exact: true })).toBeVisible();
  const name = page.getByRole('textbox', { name: 'Calibration name' });
  const previous = await name.inputValue();
  await name.fill('Uncommitted edit');
  await name.press('Escape');
  await expect(name).toHaveValue(previous);
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('button', { name: 'Step 3: Calibrate' }).click();
  await page.getByRole('radio', { name: /Standard/ }).press('ArrowRight');
  await expect(page.getByRole('radio', { name: /Rational/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Step 4: Compare' }).click();
  await expect(page.getByText('This calibration is out of date')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download undistorted' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Go to Calibrate' }).click();
  await expect(page.getByRole('button', { name: 'Update calibration' })).toBeVisible();
  expect(pageErrors).toEqual([]);
});
