import { test } from '@rstest/playwright';

// The app keeps an OpenCV worker, animations and (in camera tests) media tracks
// alive until the document unloads. Unload it while fixtures are still healthy
// so page/context teardown cannot hang on a busy renderer or open stream.
test.afterEach(async ({ page }) => {
  if (page.isClosed()) return;
  await page.goto('about:blank', { timeout: 5_000 }).catch(() => undefined);
});
