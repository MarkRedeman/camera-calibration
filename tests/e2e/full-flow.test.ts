import { expect, test } from '@rstest/playwright';
import { fileURLToPath } from 'node:url';

const DEMO_TEST_PHOTO = fileURLToPath(new URL('../../public/demo/test-scene.jpg', import.meta.url));

test('calibrates the demo set, compares straight lines, exports and persists', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  await page.getByRole('button', { name: 'Print calibration sheet' }).click();
  await expect(page.getByRole('heading', { name: /pick a target/i })).toBeVisible();

  await expect(page.getByText('Fits page')).toBeVisible();
  await page.getByRole('radio', { name: /3D · Printer/ }).click();
  await expect(page.getByText('Fits bed')).toBeVisible();
  await page.getByRole('radio', { name: /2D · Paper/ }).click();

  await page.getByRole('button', { name: 'Continue to capture' }).click();
  const targetCard = page.getByTestId('capture-target');
  await expect(targetCard).toContainText('8 × 5 inner corners');
  await expect(targetCard).toContainText('20 mm squares');
  await page.getByRole('button', { name: 'Load 18 demo photos' }).click();
  await expect(page.getByText('18 / 15 target')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('Photo review').or(page.getByText('Live camera'))).toBeVisible();

  // Capture's Change button reopens the target planner modal; changing geometry
  // with captured photos confirms in a nested dialog and can be cancelled.
  await page.getByRole('button', { name: 'Change' }).click();
  await expect(page.getByRole('heading', { name: /pick a target/i })).toBeVisible();
  await page.getByRole('radio', { name: /ChArUco · AprilTag 36h11/ }).click();
  await expect(page.getByRole('heading', { name: 'Change the calibration target?' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'Change the calibration target?' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await expect(page.getByRole('heading', { name: /pick a target/i })).toHaveCount(0);

  await page.getByRole('button', { name: 'Continue to calibration' }).click();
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

  await page.getByRole('tab', { name: 'Test photo' }).click();
  await page.locator('input[type=file]').setInputFiles(DEMO_TEST_PHOTO);
  await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual([1280, 960]);
  await expect(page.getByText('CV.UNDISTORT · STILL')).toBeVisible();
  await expect(page.getByText(/Could not show the corrected/)).toHaveCount(0);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download undistorted' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('test-scene-undistorted.png');

  // The solution and photos survive a reload via IndexedDB; a refresh shows
  // the welcome page first, then reopens the workbench where it left off.
  await page.reload();
  await page.getByRole('button', { name: 'Open the workbench' }).click();
  await expect(page.getByRole('heading', { name: /the same photo, straightened by opencv/i })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: /Library/ })).toContainText('1');
  await expect(canvas).toBeVisible({ timeout: 30_000 });

  await page.getByRole('button', { name: /Library/ }).click();
  await expect(page.getByRole('heading', { name: 'Calibration library' })).toBeVisible();
  await expect(page.getByText('Current workspace solve')).toBeVisible();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  expect(pageErrors).toEqual([]);
});
