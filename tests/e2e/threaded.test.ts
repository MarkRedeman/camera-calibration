import { expect, test } from '@rstest/playwright';
import { enterWorkbench } from './helpers';

const ISOLATION_HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

test('auto-selects the multi-threaded WASM engine when cross-origin isolated', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist', { headers: ISOLATION_HEADERS });
  await page.goto(url);
  await enterWorkbench(page);

  await expect(page.locator('header')).toContainText('OpenCV 4.13.0 · multi-thread', { timeout: 45_000 });
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  expect(await page.evaluate(() => typeof SharedArrayBuffer)).toBe('function');

  await page.getByRole('button', { name: 'Step 2: Capture' }).click();
  await page.getByRole('button', { name: 'Load 18 demo photos' }).click();
  await expect(page.getByText('18 / 15 target')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Continue to calibration' }).click();
  await page.getByRole('button', { name: /^Run calibration/ }).click();

  const rms = page.getByTestId('metric-rms');
  await expect(rms).toBeVisible({ timeout: 60_000 });
  const value = Number(/([0-9]+\.[0-9]+)/.exec(await rms.innerText())?.[1]);
  // The threaded and single-thread builds must agree numerically.
  expect(value).toBeGreaterThan(0.1);
  expect(value).toBeLessThan(0.25);
  await expect(page.locator('text=multi-threaded WASM').first()).toBeVisible();

  await page.getByRole('button', { name: 'Compare before & after' }).last().click();
  const canvas = page.locator('canvas[aria-label="Undistorted comparison image"]');
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => [element.width, element.height])).toEqual([1280, 960]);
  expect(pageErrors).toEqual([]);
});
