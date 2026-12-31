import { fileURLToPath } from 'node:url';
import { pluginReact } from '@rsbuild/plugin-react';
import { defineConfig } from '@rstest/core';

export default defineConfig({
  plugins: [pluginReact()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  testEnvironment: 'jsdom',
  setupFiles: ['./rstest.setup.ts'],
  include: ['tests/unit/**/*.test.{ts,tsx}'],
  globals: true,
});
