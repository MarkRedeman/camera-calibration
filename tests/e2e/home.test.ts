import { expect, test } from '@rstest/playwright';

test('landing page explains the workflow, demonstrates the fix and is shown again after refresh', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);

  await expect(page.locator('header')).toHaveCount(0);
  await expect(page.locator('footer')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByText('Try the demo')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /measure your lens/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /choose a sheet/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /capture photos/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Calibrate' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Compare' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Calibration workflow' })).toHaveCount(0);

  await expect(page.getByRole('button', { name: 'Print calibration sheet' })).toHaveCount(0);

  // Both stock demo images load and the comparison handle is keyboard operable.
  await expect
    .poll(() =>
      page.locator('figure img').evaluateAll((images) =>
        images.every((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0),
      ),
    )
    .toBe(true);
  const slider = page.getByRole('slider', { name: 'Compare the original and undistorted demo scene' });
  await slider.focus();
  const start = Number(await slider.inputValue());
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveValue(String(start + 1));

  await page.getByRole('button', { name: 'Start camera calibration' }).click();
  await expect(page.getByRole('button', { name: 'Step 1: Sheet' })).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('heading', { name: 'Print calibration sheet' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Preview: A4 landscape sheet/ })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Continue to capture' }).click();
  await expect(page.getByRole('heading', { name: /photograph the calibration sheet/i })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Calibration workflow' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enable camera' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

  await page.setViewportSize({ width: 320, height: 700 });
  const nav = page.getByRole('navigation', { name: 'Calibration workflow' });
  const logo = nav.getByRole('button', { name: 'Camera Calibration Lab home' });
  await expect(logo).toHaveText('Camera Calibration Lab');
  expect(await nav.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await logo.click();
  await expect(page.getByRole('heading', { name: /measure your lens/i })).toBeFocused();
  await page.getByRole('button', { name: 'Start camera calibration' }).click();
  await expect(page.getByRole('button', { name: 'Step 2: Capture' })).toHaveAttribute('aria-current', 'step');

  // Refreshing always returns to the welcome page; the saved workspace is
  // still available after clicking through to the workbench again.
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByRole('heading', { name: /measure your lens/i })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('navigation', { name: 'Calibration workflow' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Start camera calibration' }).click();
  await expect(page.getByRole('heading', { name: /photograph the calibration sheet/i })).toBeVisible();
  expect(pageErrors).toEqual([]);
});
