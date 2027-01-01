import { Server } from 'node:http';
import { test } from '@rstest/playwright';

// @rstest/playwright closes its static file server before tearing down the
// page and browser context. Keep-alive or in-flight browser requests can keep
// server.close() pending until the fixture-cleanup timeout, so destroy the
// sockets as soon as the server starts closing.
const originalClose = Server.prototype.close;
Server.prototype.close = function closeAndDestroyConnections(
  this: Server,
  callback?: (error?: Error) => void,
) {
  const result = originalClose.call(this, callback);
  this.closeAllConnections();
  return result;
};

// The app keeps an OpenCV worker, animations and (in camera tests) media tracks
// alive until the document unloads. Unload it while fixtures are still healthy
// so page/context teardown cannot hang on a busy renderer or open stream.
test.afterEach(async ({ page }) => {
  if (page.isClosed()) return;
  await page.goto('about:blank', { timeout: 5_000 }).catch(() => undefined);
});
