const ATTEMPT_KEY = 'calibration-lab:isolation-attempt';
const FAILED_KEY = 'calibration-lab:isolation-failed';

/**
 * Opt-in cross-origin isolation for static hosts that cannot set COOP/COEP.
 *
 * If the document is not isolated, register the header-adding service worker,
 * wait until it controls this page, then reload exactly once. A session guard
 * makes a failed attempt harmless: the app simply stays on the single-thread
 * OpenCV build. Dev mode never registers a worker, so HMR is unaffected.
 */
export async function enableOptionalIsolation(): Promise<void> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (process.env.NODE_ENV !== 'production') return;
  if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
  if (window.crossOriginIsolated) return;

  try {
    if (window.sessionStorage.getItem(FAILED_KEY) === '1') return;
    if (navigator.serviceWorker.controller) {
      // A controller served this navigation and we are still not isolated.
      // Do not reload in a loop; the single-thread build remains fully usable.
      window.sessionStorage.setItem(FAILED_KEY, '1');
      return;
    }
    const lastAttempt = Number(window.sessionStorage.getItem(ATTEMPT_KEY) ?? '0');
    if (Date.now() - lastAttempt < 15_000) return;
    window.sessionStorage.setItem(ATTEMPT_KEY, String(Date.now()));

    const workerUrl = new URL('sw.js', document.baseURI);
    const scope = new URL('./', document.baseURI);
    await navigator.serviceWorker.register(workerUrl, { scope: scope.pathname });
    await navigator.serviceWorker.ready;

    let reloaded = false;
    const reloadOnce = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };
    if (navigator.serviceWorker.controller) {
      reloadOnce();
      return;
    }
    navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true });
    // Some browsers claim the client without firing controllerchange first.
    window.setTimeout(reloadOnce, 900);
  } catch {
    // Service workers can be blocked (private windows, embedded webviews,
    // strict CSP). Threaded OpenCV is an enhancement, never a requirement.
    try {
      window.sessionStorage.setItem(FAILED_KEY, '1');
    } catch {
      // sessionStorage may itself be unavailable.
    }
  }
}
