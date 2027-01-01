import { expect, type Page } from '@rstest/playwright';
import type { Download } from 'playwright';

/** Leave the landing page and confirm the workbench shell is visible. */
export async function enterWorkbench(page: Page): Promise<void> {
  const cta = page.getByRole('button', { name: 'Start camera calibration' }).first();
  await expect(cta).toBeVisible({ timeout: 30_000 });
  await cta.click();
  await expect(page.getByRole('navigation', { name: 'Calibration workflow' })).toBeVisible();
}

/** Run an action that starts a download and wait until the file is complete. */
export async function downloadFrom(page: Page, trigger: () => Promise<void>): Promise<Download> {
  const downloadPromise = page.waitForEvent('download');
  await trigger();
  const download = await downloadPromise;
  await download.path();
  return download;
}

/** Wait for the debounced workspace save to persist a given step. */
export async function waitForPersistedStep(page: Page, step: string): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(async (expected) => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open('camera-calibration-lab', 1);
          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve(request.result);
        });
        try {
          return await new Promise<string | null>((resolve, reject) => {
            const request = db.transaction('kv', 'readonly').objectStore('kv').get('current');
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              const stored = request.result as { step?: string } | undefined;
              resolve(stored?.step === expected ? expected : null);
            };
          });
        } finally {
          db.close();
        }
      }, step),
    )
    .toBe(step);
}
