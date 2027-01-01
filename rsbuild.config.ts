import { fileURLToPath } from 'node:url';
import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginTailwindcss } from '@rsbuild/plugin-tailwindcss';

// Every Rsbuild dev/preview response carries these headers so the page is
// cross-origin isolated and the multi-threaded OpenCV build is selected out of
// the box. On static hosts that cannot set headers, public/sw.js adds them;
// the client still falls back to the single-thread build if isolation is lost.
// Worker scripts need their own COEP + CORP too, not just the HTML document.
const crossOriginIsolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

export default defineConfig({
  plugins: [pluginReact(), pluginTailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  html: {
    template: './src/index.html',
    favicon: './public/favicon.svg',
    title: 'Camera Calibration Lab',
    meta: {
      'theme-color': '#061426',
      description: 'Calibrate your camera in the browser with OpenCV WebAssembly. Private, local and open source.',
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
    },
  },
  server: {
    port: 3000,
    host: '127.0.0.1',
    headers: crossOriginIsolationHeaders,
  },
});
