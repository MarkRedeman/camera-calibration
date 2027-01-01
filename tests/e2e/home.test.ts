import { expect, test } from '@rstest/playwright';

test('landing page explains the workflow, demonstrates the fix and is shown again after refresh', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);

  await expect(page.locator('header')).toHaveCount(0);
  await expect(page.locator('footer')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /measure your lens/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /print the target/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /photograph it from every angle/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /solve and compare/i })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Calibration workflow' })).toHaveCount(0);

  // The target planner opens as a modal instead of living inline on the welcome page.
  await page.getByRole('button', { name: 'Print calibration sheet' }).click();
  await expect(page.getByRole('heading', { name: /pick a target/i })).toBeVisible();
  await expect(page.getByRole('img', { name: /Preview of a A4 landscape sheet/ })).toBeVisible();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await expect(page.getByRole('heading', { name: /pick a target/i })).toHaveCount(0);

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
  await expect(page.getByRole('heading', { name: /photograph the board from every angle/i })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Calibration workflow' })).toBeVisible();

  // Refreshing always returns to the welcome page; the saved workspace is
  // still available after clicking through to the workbench again.
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByRole('heading', { name: /measure your lens/i })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('navigation', { name: 'Calibration workflow' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open the workbench' }).click();
  await expect(page.getByRole('heading', { name: /photograph the board from every angle/i })).toBeVisible();
  expect(pageErrors).toEqual([]);
});
