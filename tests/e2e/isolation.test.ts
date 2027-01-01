import { expect, test as base } from '@rstest/playwright';
import type { PlaywrightOptions } from '@rstest/playwright';
import { enterWorkbench } from './helpers';

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;

// Unlike the other suites, this one allows service workers. The built app is
// served WITHOUT COOP/COEP and the optional /sw.js worker adds them itself.
const test = base.extend({
  playwright: {
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      args: ['--no-sandbox'],
    },
    contextOptions: { viewport: { width: 1440, height: 1000 }, serviceWorkers: 'allow' },
  } satisfies PlaywrightOptions,
});

test('self-isolates through the optional service worker and selects the threaded engine', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  let navigations = 0;
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) navigations += 1;
  });

  const { url } = await serve('./dist');
  await page.goto(url);
  await expect.poll(() => page.evaluate(() => crossOriginIsolated), { timeout: 45_000 }).toBe(true);

  // Give the page time to prove it does not reload in a loop.
  await page.waitForTimeout(2200);
  expect(navigations).toBeLessThanOrEqual(2);
  await enterWorkbench(page);
  await expect(page.getByRole('heading', { name: /choose a calibration sheet/i })).toBeVisible();
  await page.getByRole('button', { name: 'Step 2: Capture' }).click();
  await expect(page.locator('[data-engine="threaded"]')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText(/Multi-thread|Single-thread/)).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
