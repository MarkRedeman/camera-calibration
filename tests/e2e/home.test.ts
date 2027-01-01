import { expect, test } from '@rstest/playwright';
import { waitForPersistedStep } from './helpers';

test('landing page explains the workflow, demonstrates the fix and is shown again after refresh', async ({ page, serve }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const { url } = await serve('./dist');
  await page.goto(url);
  await expect(page).toHaveTitle('Camera Calibration');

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

  // The compact agent field is a copyable prompt linking to the published skill.
  const baseUrl = new URL('.', page.url());
  const origin = new URL(page.url()).origin;
  const llmsUrl = new URL('llms.txt', baseUrl).href;
  const cameraSkillUrl = new URL('skills/camera-calibration-lab/SKILL.md', baseUrl).href;
  const agentPrompt = `Read the Camera Calibration skill at ${cameraSkillUrl} and use it to help me calibrate my camera.`;
  await expect(page.locator('main a[target="_blank"]')).toHaveCount(1);
  const skillLink = page.getByRole('link', { name: agentPrompt });
  await expect(skillLink).toHaveAttribute('href', cameraSkillUrl);
  await expect(skillLink).toHaveAttribute('title', agentPrompt);
  await expect(skillLink).toHaveText(agentPrompt);
  expect(cameraSkillUrl.startsWith(`${origin}/`)).toBe(true);
  await expect(page.getByRole('button', { name: 'Copy agent prompt' })).toBeVisible();

  const llmsResponse = await page.request.get(llmsUrl);
  expect(llmsResponse.status()).toBe(200);
  const llmsText = await llmsResponse.text();
  expect(llmsText.split('\n')[0]).toBe('# Camera Calibration');
  expect(llmsText).toContain('skills/camera-calibration-lab/SKILL.md');
  const skillResponse = await page.request.get(cameraSkillUrl);
  expect(skillResponse.status()).toBe(200);
  expect(await skillResponse.text()).toContain('name: camera-calibration-lab');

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
  const logo = nav.getByRole('button', { name: 'Camera Calibration home' });
  await expect(logo).toHaveText('Camera Calibration');
  expect(await nav.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await logo.click();
  await expect(page.getByRole('heading', { name: /measure your lens/i })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Copy agent prompt' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.getByRole('button', { name: 'Start camera calibration' }).click();
  await expect(page.getByRole('button', { name: 'Step 2: Capture' })).toHaveAttribute('aria-current', 'step');

  // Refreshing always returns to the welcome page; the saved workspace is
  // still available after clicking through to the workbench again.
  await waitForPersistedStep(page, 'capture');
  await page.reload();
  await expect(page.getByRole('heading', { name: /measure your lens/i })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('navigation', { name: 'Calibration workflow' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Start camera calibration' }).click();
  await expect(page.getByRole('heading', { name: /photograph the calibration sheet/i })).toBeVisible();
  expect(pageErrors).toEqual([]);
});
