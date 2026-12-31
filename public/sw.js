/*
 * Optional cross-origin isolation worker for Camera Calibration Lab.
 *
 * SharedArrayBuffer (and therefore OpenCV's multi-threaded WASM build) is only
 * available in a cross-origin isolated document. When the static host does not
 * send COOP/COEP, this service worker adds them to same-origin navigation
 * responses, and adds COEP + CORP to every same-origin subresource. The
 * subresource headers matter for workers: a dedicated worker does not inherit
 * COEP from the page, so Emscripten's nested pthread workers would otherwise
 * be blocked with ERR_BLOCKED_BY_RESPONSE. It never caches; every request is
 * fetched fresh from the network.
 */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  const isNavigation = request.mode === 'navigate';
  event.respondWith(
    (async () => {
      const response = await fetch(request);
      // Opaque or error responses cannot be rebuilt meaningfully; let the
      // browser handle them directly.
      if (response.type === 'opaque' || response.type === 'opaqueredirect') return response;
      const headers = new Headers(response.headers);
      // Workers do not inherit COEP from the document. Every script (and the
      // WASM / other subresources) needs its own COEP + CORP for the nested
      // Emscripten pthread workers to load on an isolated page.
      headers.set('Cross-Origin-Resource-Policy', 'same-origin');
      headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
      if (isNavigation) headers.set('Cross-Origin-Opener-Policy', 'same-origin');
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    })(),
  );
});
