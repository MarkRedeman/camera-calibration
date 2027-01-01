import { expect, test as base } from '@rstest/playwright';
import { fileURLToPath } from 'node:url';
import type { PlaywrightOptions } from '@rstest/playwright';
import { enterWorkbench } from './helpers';

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;
const FAKE_CAMERA_VIDEO = fileURLToPath(new URL('../fixtures/fake-camera-checkerboard.y4m', import.meta.url));

// Chromium loops this 640x480 (4:3) checkerboard clip whenever the page opens
// a camera, which matches the aspect ratio of the 1280x960 demo calibration.
const launchOptions = {
  ...(executablePath ? { executablePath } : {}),
  args: [
    '--no-sandbox',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-video-capture=${FAKE_CAMERA_VIDEO}`,
  ],
};

const test = base.extend({
  playwright: {
    launchOptions,
    contextOptions: {
      viewport: { width: 1440, height: 1000 },
      serviceWorkers: 'block',
      permissions: ['camera'],
    },
  } satisfies PlaywrightOptions,
});

// Same fake camera, but service workers are allowed so the production build
// can self-isolate and switch to the multi-threaded OpenCV engine.
const isolatedTest = base.extend({
  playwright: {
    launchOptions,
    contextOptions: {
      viewport: { width: 1440, height: 1000 },
      serviceWorkers: 'allow',
      permissions: ['camera'],
    },
  } satisfies PlaywrightOptions,
});

test('detects the board in the live preview and captures a usable photo', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  await enterWorkbench(page);

  await page.getByRole('button', { name: 'Step 2: Capture' }).click();
  await expect(page.getByText('Board found · 40 corners')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Camera settings' }).click();
  await page.getByLabel('Resolution', { exact: true }).selectOption('640x480');
  await page.getByRole('button', { name: 'Apply settings' }).click();
  await expect(page.getByText('Capturing at the selected resolution')).toBeVisible();
  await expect(page.getByRole('button', { name: /Capture photo/ })).toBeEnabled();
  await page.getByRole('button', { name: /Capture photo/ }).click();
  await expect(page.getByText('1 photo')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Capture 01')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Captured photos' })).toContainText('640×480');
  // Leave capture so the fake-camera stream stops before fixture teardown;
  // Chromium can hang closing a context while a Y4M capture stream is live.
  await page.getByRole('button', { name: 'Camera Calibration home' }).click();
  await expect(page.getByRole('button', { name: 'Start camera calibration' }).first()).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('applies live undistortion with cv.remap after calibrating the demo set', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  await enterWorkbench(page);

  await page.getByRole('button', { name: 'Step 2: Capture' }).click();
  await page.getByRole('button', { name: 'Load 18 demo photos' }).click();
  await expect(page.getByText('18 photos')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Continue to calibration' }).click();
  await page.getByRole('button', { name: /^Run calibration/ }).click();
  await expect(page.getByTestId('metric-rms')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Compare before & after' }).last().click();

  await page.getByRole('tab', { name: 'Live camera' }).click();
  await page.getByRole('button', { name: 'Start camera' }).first().click();
  await expect(page.getByText('Live undistortion running')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Live video', { exact: true })).toBeVisible();
  const canvas = page.locator('canvas[aria-label="Undistorted comparison image"]');
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => [element.width, element.height])).toEqual([640, 480]);
  await expect(page.getByText(/Could not show the corrected image/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Stop camera' }).click();
  await expect(page.getByRole('button', { name: 'Start camera' }).first()).toBeVisible();
  expect(pageErrors).toEqual([]);
});

isolatedTest('live remapping also works on the multi-threaded engine after service-worker isolation', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  // The first load self-isolates through /sw.js and reloads once.
  await expect.poll(() => page.evaluate(() => crossOriginIsolated), { timeout: 45_000 }).toBe(true);
  await enterWorkbench(page);

  await page.getByRole('button', { name: 'Step 2: Capture' }).click();
  await expect(page.locator('[data-engine="threaded"]')).toBeVisible({ timeout: 45_000 });
  await page.getByRole('button', { name: 'Load 18 demo photos' }).click();
  await expect(page.getByText('18 photos')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Continue to calibration' }).click();
  await page.getByRole('button', { name: /^Run calibration/ }).click();
  await expect(page.getByTestId('metric-rms')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Compare before & after' }).last().click();
  await page.getByRole('tab', { name: 'Live camera' }).click();
  await page.getByRole('button', { name: 'Start camera' }).first().click();
  await expect(page.getByText('Live undistortion running')).toBeVisible({ timeout: 30_000 });
  const canvas = page.locator('canvas[aria-label="Undistorted comparison image"]');
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => [element.width, element.height])).toEqual([640, 480]);
  await expect(page.getByText(/Could not show the corrected image/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Stop camera' }).click();
  await expect(page.getByRole('button', { name: 'Start camera' }).first()).toBeVisible();
  expect(pageErrors).toEqual([]);
});
