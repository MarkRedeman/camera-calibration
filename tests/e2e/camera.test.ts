import { expect, test as base } from '@rstest/playwright';
import { fileURLToPath } from 'node:url';
import type { PlaywrightOptions } from '@rstest/playwright';
import { enterWorkbench } from './helpers';

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;
const DEMO_VIEW = fileURLToPath(new URL('../../public/demo/view-01.jpg', import.meta.url));

// A Chromium instance with a fake camera lets us exercise permission,
// preview and still capture without any real hardware.
const test = base.extend({
  playwright: {
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      args: [
        '--no-sandbox',
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream=device-count=2',
      ],
    },
    contextOptions: {
      viewport: { width: 1440, height: 1000 },
      serviceWorkers: 'block',
      // Chromium no longer reflects --use-fake-ui-for-media-stream in the
      // Permissions API, and the app auto-connects when camera access is granted.
      permissions: ['camera'],
    },
  } satisfies PlaywrightOptions,
});

test('connects to a detected camera automatically and reports unusable captures', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  await enterWorkbench(page);

  await page.getByRole('button', { name: 'Step 2: Capture' }).click();
  await expect(page.getByText('Live camera')).toBeVisible();
  const shutter = page.getByRole('button', { name: /Capture photo/ });
  await expect(shutter).toBeEnabled({ timeout: 20_000 });
  await expect(page.getByText('Looking for the checkerboard…')).toBeVisible();
  const settings = page.getByRole('button', { name: 'Camera settings' });
  const picker = page.getByRole('combobox', { name: 'Choose camera' });
  for (const width of [1440, 320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const cameraBox = await picker.boundingBox();
    const settingsBox = await settings.boundingBox();
    expect(settingsBox!.x).toBeGreaterThanOrEqual(cameraBox!.x + cameraBox!.width);
    expect(settingsBox!.x + settingsBox!.width).toBeLessThanOrEqual(width);
    expect(Math.abs(cameraBox!.y - settingsBox!.y)).toBeLessThan(8);
  }
  await settings.click();
  await page.getByLabel('Resolution', { exact: true }).selectOption('1280x720');
  await page.getByLabel('Frame rate', { exact: true }).selectOption('15');
  await page.getByRole('button', { name: 'Apply settings' }).click();
  await expect(page.getByText('1280 × 720 · 15 fps')).toBeVisible();
  await expect.poll(() => page.locator('video').evaluate((el: HTMLVideoElement) => [el.videoWidth, el.videoHeight])).toEqual([1280, 720]);
  await page.getByRole('button', { name: 'Reconnect camera' }).click();
  await expect(page.getByText('1280 × 720 · 15 fps')).toBeVisible();

  // The fake camera shows a test pattern, not a checkerboard, so the capture
  // path must run and reject the frame with an explanation instead of adding it.
  await shutter.click();
  await expect(page.getByText(/were not added|was not added/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/No complete 8 × 5 inner-corner grid found/)).toBeVisible();
  await expect(page.getByText('0 photos')).toBeVisible();

  // Uploading a real demo view through the file picker uses the same pipeline.
  await page.locator('input[type=file]').first().setInputFiles(DEMO_VIEW);
  await expect(page.getByText('1 photo')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('1 photo')).toBeVisible();

  await page.getByRole('button', { name: 'Camera Calibration home' }).click();
  await page.getByRole('button', { name: 'Start camera calibration' }).click();
  await expect(page.getByText('1 photo')).toBeVisible();

  expect(pageErrors).toEqual([]);
});
