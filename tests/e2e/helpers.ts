import { expect, type Page } from '@rstest/playwright';

/** Leave the landing page and confirm the workbench shell is visible. */
export async function enterWorkbench(page: Page): Promise<void> {
  const cta = page.getByRole('button', { name: 'Start camera calibration' }).first();
  await expect(cta).toBeVisible({ timeout: 30_000 });
  await cta.click();
  await expect(page.getByRole('navigation', { name: 'Calibration workflow' })).toBeVisible();
}
