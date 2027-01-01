import { defineConfig } from '@rstest/core';
import { definePlaywrightConfig } from '@rstest/playwright/config';

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;

export default defineConfig({
  extends: definePlaywrightConfig({
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      args: ['--no-sandbox'],
    },
    contextOptions: { viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' },
  }),
  testEnvironment: 'node',
  setupFiles: ['./tests/e2e/setup.ts'],
  include: ['tests/e2e/**/*.test.ts'],
  testTimeout: 120_000,
  hookTimeout: 60_000,
  expect: { poll: { timeout: 20_000 } },
});
