import { expect, test } from '@rstest/playwright';

test('downloads the default A4 PDF and 3D-printable STL files', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  await page.getByRole('button', { name: 'Print calibration sheet' }).click();
  await expect(page.getByRole('heading', { name: /pick a target/i })).toBeVisible();

  await expect(page.getByLabel('Target name')).toHaveCount(0);
  await expect(page.getByRole('img', { name: /Preview of a A4 landscape sheet with a 8 by 5 checkerboard/ })).toBeVisible();
  await expect(page.getByText('Presets')).toBeVisible();
  await expect(page.getByLabel('Inner corner columns', { exact: true })).toBeHidden();
  await page.getByText('Advanced options').click();
  await expect(page.getByLabel('Inner corner columns', { exact: true })).toBeVisible();
  await expect(page.getByText(/Why change these\?/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download STL', exact: true })).toHaveCount(0);
  const pdfPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF sheet' }).click();
  const pdf = await pdfPromise;
  expect(pdf.suggestedFilename()).toBe('checkerboard_8x5_20mm_a4_landscape.pdf');
  await expect(page.getByText(/PDF sheet generated/)).toBeVisible();

  await page.getByRole('radio', { name: /3D · Printer/ }).click();
  await expect(page.getByRole('button', { name: 'Download PDF sheet' })).toHaveCount(0);
  const stlPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download STL', exact: true }).click();
  const stl = await stlPromise;
  expect(stl.suggestedFilename()).toBe('checkerboard_8x5_20mm.stl');
  await expect(page.getByText(/Combined STL generated: substrate and raised squares/)).toBeVisible();

  const basePromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Base', exact: true }).click();
  expect((await basePromise).suggestedFilename()).toBe('checkerboard_8x5_20mm_base.stl');

  const padsPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Pads', exact: true }).click();
  expect((await padsPromise).suggestedFilename()).toBe('checkerboard_8x5_20mm_pads.stl');

  const threeMfPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PrusaSlicer 3MF', exact: true }).click();
  expect((await threeMfPromise).suggestedFilename()).toBe('checkerboard_8x5_20mm_2color_prusaslicer.3mf');
  await expect(page.getByText(/PrusaSlicer 3MF generated/)).toBeVisible();
  expect(pageErrors).toEqual([]);
});
