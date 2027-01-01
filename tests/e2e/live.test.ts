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
    contextOptions: { viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' },
  } satisfies PlaywrightOptions,
});

// Same fake camera, but service workers are allowed so the production build
// can self-isolate and switch to the multi-threaded OpenCV engine.
const isolatedTest = base.extend({
  playwright: {
    launchOptions,
    contextOptions: { viewport: { width: 1440, height: 1000 }, serviceWorkers: 'allow' },
  } satisfies PlaywrightOptions,
});

test('detects the board in the live preview and captures a usable photo', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  await enterWorkbench(page);
  await expect(page.locator('header')).toContainText('OpenCV 4.13.0 · single-thread', { timeout: 40_000 });

  await page.getByRole('button', { name: 'Step 2: Capture' }).click();
  await expect(page.getByText('Board found · 40 corners')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: /Capture photo/ })).toBeEnabled();
  await page.getByRole('button', { name: /Capture photo/ }).click();
  await expect(page.getByText('1 / 15 target')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Capture 01')).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('applies live undistortion with cv.remap after calibrating the demo set', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  await enterWorkbench(page);
  await expect(page.locator('header')).toContainText('OpenCV 4.13.0 · single-thread', { timeout: 40_000 });

  await page.getByRole('button', { name: 'Step 2: Capture' }).click();
  await page.getByRole('button', { name: 'Load 18 demo photos' }).click();
  await expect(page.getByText('18 / 15 target')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Continue to calibration' }).click();
  await page.getByRole('button', { name: /^Run calibration/ }).click();
  await expect(page.getByTestId('metric-rms')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Compare before & after' }).last().click();

  await page.getByRole('tab', { name: 'Live camera' }).click();
  await page.getByRole('button', { name: 'Start camera' }).first().click();
  await expect(page.getByText('Live undistortion running')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('cv.remap · live')).toBeVisible();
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
  await expect(page.locator('header')).toContainText('OpenCV 4.13.0 · multi-thread', { timeout: 45_000 });
  await enterWorkbench(page);

  await page.getByRole('button', { name: 'Step 2: Capture' }).click();
  await page.getByRole('button', { name: 'Load 18 demo photos' }).click();
  await expect(page.getByText('18 / 15 target')).toBeVisible({ timeout: 60_000 });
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
  expect(pageErrors).toEqual([]);
});
