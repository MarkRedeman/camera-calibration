import { expect, test } from '@rstest/playwright';

test('landing page explains the workflow, demonstrates the fix and opens the workbench once', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);

  await expect(page.getByRole('heading', { name: /measure your lens/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /print the target/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /photograph it from every angle/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /solve and compare/i })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Calibration workflow' })).toHaveCount(0);

  // Both stock demo images load and the comparison handle is keyboard operable.
  await expect
    .poll(() =>
      page.locator('figure img').evaluateAll((images) =>
        images.every((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0),
      ),
    )
    .toBe(true);
  const slider = page.getByRole('slider', { name: 'Compare the original and undistorted demo scene' });
  await expect(slider).toHaveValue('46');
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveValue('47');

  await page.getByRole('button', { name: 'Open the workbench' }).click();
  await expect(page.getByRole('heading', { name: /pick a target/i })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Calibration workflow' })).toBeVisible();

  // A returning visitor lands straight in the workbench; the brand link can
  // still reopen the landing page without losing the current workflow.
  // Give the debounced IndexedDB save a moment to persist the entry flag.
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByRole('heading', { name: /pick a target/i })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Open the workbench' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Camera Calibration Lab — home' }).click();
  await expect(page.getByRole('heading', { name: /measure your lens/i })).toBeVisible();
  await page.getByRole('button', { name: 'Open the workbench' }).click();
  await expect(page.getByRole('heading', { name: /pick a target/i })).toBeVisible();
  expect(pageErrors).toEqual([]);
});
