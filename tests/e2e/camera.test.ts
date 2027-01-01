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
        '--use-fake-device-for-media-stream',
      ],
    },
    contextOptions: { viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' },
  } satisfies PlaywrightOptions,
});

test('connects to a detected camera automatically and reports unusable captures', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  await enterWorkbench(page);
  await expect(page.locator('header')).toContainText('OpenCV 4.13.0 · single-thread', { timeout: 40_000 });

  await page.getByRole('button', { name: 'Step 2: Capture' }).click();
  await expect(page.getByText('Live camera')).toBeVisible();
  const shutter = page.getByRole('button', { name: /Capture photo/ });
  await expect(shutter).toBeEnabled({ timeout: 20_000 });
  await expect(page.getByText('Looking for the checkerboard…')).toBeVisible();

  // The fake camera shows a test pattern, not a checkerboard, so the capture
  // path must run and reject the frame with an explanation instead of adding it.
  await shutter.click();
  await expect(page.getByText(/were not added|was not added/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/No complete 8 × 5 inner-corner grid found/)).toBeVisible();
  await expect(page.getByText('0 / 15 target')).toBeVisible();

  // Uploading a real demo view through the file picker uses the same pipeline.
  await page.locator('input[type=file]').first().setInputFiles(DEMO_VIEW);
  await expect(page.getByText('1 / 15 target')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('1 / 15 target')).toBeVisible();

  expect(pageErrors).toEqual([]);
});
