import { expect, test } from '@rstest/playwright';

test('ChArUco target previews, downloads, calibrates the AprilTag demo set and compares', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  await page.getByRole('button', { name: 'Start camera calibration' }).click();
  await expect(page.getByRole('heading', { name: /choose a calibration sheet/i })).toBeVisible();

  await page.getByRole('radio', { name: /ChArUco · AprilTag 36h11/ }).click();
  await expect(page.getByText(/Markers: 22.5 mm inside 30 mm squares/)).toBeVisible();
  await expect(page.getByRole('radio', { name: /ChArUco · AprilTag 36h11/ })).toHaveAttribute('aria-checked', 'true');

  // The worker renders the AprilTag board for previews, the PDF and the STL.
  const pdfButton = page.getByRole('button', { name: 'Download PDF sheet' });
  await expect(pdfButton).toBeEnabled({ timeout: 30_000 });
  const pdfPromise = page.waitForEvent('download');
  await pdfButton.click();
  expect((await pdfPromise).suggestedFilename()).toBe('charuco_6x4_30mm_a4_landscape.pdf');
  await expect(page.getByText(/PDF sheet generated/)).toBeVisible();

  await page.getByRole('radio', { name: /3D · Printer/ }).click();
  const stlButton = page.getByRole('button', { name: 'Download STL', exact: true });
  await expect(stlButton).toBeEnabled({ timeout: 30_000 });
  const stlPromise = page.waitForEvent('download');
  await stlButton.click();
  expect((await stlPromise).suggestedFilename()).toBe('charuco_6x4_30mm_22.5mm.stl');
  await expect(page.getByText(/Combined STL generated: substrate and raised ChArUco pattern/)).toBeVisible();
  await expect(page.getByRole('application', { name: /Interactive 3D plate preview/ })).toBeVisible();

  const threeMfPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PrusaSlicer 3MF', exact: true }).click();
  expect((await threeMfPromise).suggestedFilename()).toBe('charuco_6x4_30mm_22.5mm_2color_prusaslicer.3mf');

  await page.getByRole('button', { name: 'Continue to capture' }).click();
  const targetCard = page.getByTestId('capture-target');
  await expect(targetCard).toContainText('6 × 4 squares');
  await expect(targetCard).toContainText('22.5 mm markers');
  await page.getByRole('button', { name: 'Load ChArUco demo photos' }).click();
  await expect(page.getByText('16 photos')).toBeVisible({ timeout: 90_000 });
  const gallery = page.getByRole('group', { name: 'Captured photos' });
  await expect(gallery.getByRole('button', { name: /^Review/ })).toHaveCount(16);
  expect(await gallery.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await gallery.getByRole('button', { name: 'Review ChArUco view 16' }).click();
  await expect(page.getByRole('img', { name: 'ChArUco view 16' })).toBeVisible();

  await page.getByRole('button', { name: 'Continue to calibration' }).click();
  await expect(page.getByText('up to 15 corners / view')).toBeVisible();
  await page.getByRole('button', { name: /^Run calibration/ }).click();
  const rmsMetric = page.getByTestId('metric-rms');
  await expect(rmsMetric).toBeVisible({ timeout: 60_000 });
  const rms = Number(/([0-9]+\.[0-9]+)/.exec(await rmsMetric.innerText())?.[1]);
  expect(rms).toBeGreaterThan(0.05);
  expect(rms).toBeLessThan(0.5);
  await expect(page.getByText('No quality warnings')).toBeVisible();
  await expect(page.getByText('partial boards contribute fewer corners')).toBeVisible();
  await expect(page.locator('table tbody tr')).toHaveCount(16);

  await page.getByRole('button', { name: 'Compare before & after' }).last().click();
  const canvas = page.locator('canvas[aria-label="Undistorted comparison image"]');
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => [el.width, el.height])).toEqual([1280, 960]);
  await expect(page.getByText(/Could not show the corrected/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Library/ })).toContainText('1');
  expect(pageErrors).toEqual([]);
});
