import { expect, test } from '@rstest/playwright';

test('downloads the default A4 PDF and 3D-printable STL files', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  await page.getByRole('button', { name: 'Start camera calibration' }).click();
  await expect(page.getByRole('heading', { name: /choose a calibration sheet/i })).toBeVisible();

  await expect(page.getByLabel('Target name')).toHaveCount(0);
  await expect(page.getByRole('img', { name: /Preview: A4 landscape sheet with 8 by 5 checkerboard/ })).toBeVisible();
  await expect(page.getByText('Presets')).toBeVisible();
  await expect(page.getByLabel('Inner corner columns', { exact: true })).toBeHidden();
  await page.getByText('Custom sheet dimensions').click();
  await expect(page.getByLabel('Inner corner columns', { exact: true })).toBeVisible();
  await expect(page.getByText(/8 × 5 inner corners has 9 × 6 squares/)).toBeVisible();
  const columns = page.getByLabel('Inner corner columns', { exact: true });
  await columns.fill('');
  await columns.pressSequentially('10');
  await columns.press('Enter');
  await expect(page.getByText(/10 × 5 inner corners has 11 × 6 squares/)).toBeVisible();
  await columns.fill('8');
  await columns.press('Enter');
  await expect(page.getByRole('button', { name: 'Download STL', exact: true })).toHaveCount(0);
  const pdfPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF sheet' }).click();
  const pdf = await pdfPromise;
  expect(pdf.suggestedFilename()).toBe('checkerboard_8x5_20mm_a4_landscape.pdf');
  await expect(page.getByText(/PDF sheet generated/)).toBeVisible();

  await page.getByRole('radio', { name: /3D · Printer/ }).click();
  const printer = page.getByRole('combobox', { name: 'Printer bed' });
  await printer.selectOption({ label: 'Prusa CORE One · 250 × 220' });
  await expect(page.getByText('Fits bed')).toBeVisible();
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
  await page.getByRole('button', { name: 'Continue to capture' }).click();
  await page.getByRole('button', { name: 'Change sheet' }).click();
  await expect(page.getByRole('radio', { name: /3D · Printer/ })).toHaveAttribute('aria-checked', 'true');
  await expect(printer).toHaveValue('prusa-core-one');
  expect(pageErrors).toEqual([]);
});
