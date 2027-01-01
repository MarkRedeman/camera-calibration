# TODO / progress log

_Last updated: 2027-01-01_

Legend: `[x]` done and covered by tests or verified manually; `[ ]` not done / next.

## Done

### Foundation and tooling
- [x] React 19 + TypeScript + Rsbuild 2 + Tailwind CSS v4; no Geti UI.
- [x] Rstest for unit/component tests (no Vitest) and Rstest + `@rstest/playwright` for E2E (no `@playwright/test` runner).
- [x] Rslint flat config with TypeScript, React, hooks and jsx-a11y presets; `npm run lint` passes.
- [x] Self-hosted variable fonts (Space Grotesk, JetBrains Mono) and a shared Tailwind design-token/primitive layer.
- [x] Blueprint redesign: Intel Blue `#0068B5` and Intel Cyan `#00C7FD` palette, two-scale drafting grid, registration-bracket panels, ruled preview wells, technical checkboxes and mono uppercase labels/buttons.
- [x] Minimal chromeless shell: removed the header, footer, drawing metadata and edge rulers; Library moved into the workflow bar and the engine preloads silently.
- [x] `README.md`, `AGENTS.md`, `TODO.md`.

### OpenCV WebAssembly
- [x] Dockerfile + build script for OpenCV 4.13.0, pinned `emscripten/emsdk:4.0.7`, custom export whitelist.
- [x] Both `single` and `threaded` (pthreads) variants compiled manually; artifacts + manifest SHA-256 under `public/opencv/4.13.0/`.
- [x] Confirmed exports in both variants: `findChessboardCorners`, `cornerSubPix`, `calibrateCameraExtended`, `undistort`, `getOptimalNewCameraMatrix`, `initUndistortRectifyMap`, `remap`, `Rodrigues`, helpers.
- [x] `cv.undistort` for stills; cached `initUndistortRectifyMap` + `remap` for live video.
- [x] Comlink-exposed classic vision worker; ImageBitmap transfer; manual Mat cleanup; cancel by worker termination; generation-guarded client.
- [x] Automatic engine choice: threaded when cross-origin isolated, single otherwise; fallback to single if threaded init fails or times out (15 s guard for hung pthread startup).
- [x] Optional production service worker (`public/sw.js`) adds COOP/COEP + CORP to document **and every script/subresource**; one-time reload loop guard; threaded engine verified through it, including live remapping.
- [x] `rsbuild.config.ts` sends COOP/COEP/CORP headers on every dev and preview response, so `npm run dev` and `npm run preview` select the threaded engine with no env flag (manual header + browser verification done).

### Targets / sheets
- [x] Shared target geometry: inner corners, squares, mm dimensions, parity, validation, presets.
- [x] Vector PDF sheets (A4 / US Letter, portrait/landscape, quiet border, 100 mm ruler, fit validation, captions).
- [x] Binary STL: substrate + raised pads, combined/base/pads parts, border/thickness/relief controls, inverted parity, bed presets + rotation-aware fit warning, closed-mesh validation.
- [x] Combined 2D paper and 3D printer cards (options + preview together) with distinct paper/blueprint styling; interactive React Three Fiber plate preview (drag, arrow keys, reset); print guidance for single-extruder filament swap and multi-material printing.
- [x] Geometry change with existing photos prompts and clears captures/current solve after confirmation.
- [x] Default target adjusted to 8 × 5 corners / 20 mm so the default A4 sheet and 256 mm bed fit.

### Capture
- [x] Camera permission flow, device enumeration after permission, preferred/last-used camera auto-connect, camera picker, reconnect, hot-plug handling, tailored error states (denied / busy / missing / insecure / unsupported).
- [x] `ImageCapture.takePhoto` with canvas fallback; still capture at available resolution.
- [x] Live preview overlay via worker detection (40 corners for demo target), throttled/dropped frames.
- [x] Hands-free auto capture (stability + novelty + cooldown) and Space-bar shutter.
- [x] Multi-file upload + drag/drop, EXIF orientation, canonical working-frame normalisation, mixed-aspect rejection.
- [x] Sharpness / exposure metrics and warnings, quality notes in review, coverage heatmap and pose-variety hints.
- [x] Filmstrip review, remove, clear all confirmation.
- [x] **Target in use** card on Capture shows the active name, inner-corner grid and square size, with a shortcut back to the Target step.
- [x] Bundled 18-view synthetic demo set with known ground truth; "Load 18 demo photos".

### Calibration
- [x] Standard (5) and rational (8) distortion models.
- [x] `calibrateCameraExtended` solve with RMS, per-view errors, standard deviations, intrinsics, FOV, extrinsics table.
- [x] Quality warnings (view count, RMS, outlier candidates, focal plausibility, principal point, little tilt, rational overfit risk).
- [x] Include/exclude views, outlier marking, re-solve, stale-result fingerprint banner.
- [x] World-reference pinning with camera-in-board-frame pose.
- [x] Rename, JSON export/copy, in-place library updates, solution persisted in IndexedDB.
- [x] Calibration cancel/recover.

### Compare / library
- [x] Side-by-side original vs undistorted for calibration photo, uploaded test photo, or live camera.
- [x] Alpha, valid-pixel crop, synchronised zoom/pan, PNG download.
- [x] Live camera in Compare with map caching, 1280 px processing cap and frame dropping.
- [x] Saved calibration picker; library dialog with rename, compare, export, delete confirmation.
- [x] Workspace/library persistence across reloads (IndexedDB), quotas surfaced as a warning.

### Landing page
- [x] Hero page shown on every fresh load/refresh; CTA enters the workbench with the saved workspace restored.
- [x] Draggable/keyboard-accessible before/after slider using the synthetic stock scene (`test-scene.jpg` partially clipped over the undistorted `test-scene-undistorted.jpg` rendered from the demo ground-truth camera model).
- [x] Three-step overview (Print target → Photograph from every angle → Solve and compare) and single primary CTA; keeps the blueprint styling, stays responsive without horizontal overflow.

### Verification
- [x] 47 Rstest unit/component tests (math, quality, workspace, sheets/PDF/STL, pose, summary, UI primitives).
- [x] 9 E2E browser tests: landing page (content, images, keyboard slider, welcome page on refresh, workbench entry/persistence), full demo flow + persistence, explicit-header threaded solve, service-worker isolation + threaded engine, fake-camera permission/capture/upload, PDF/STL downloads, live detection + capture, still/live compare, threaded live remap through the SW.
- [x] Typecheck, lint and production build pass. Mobile (390 × 844) manual smoke check shows no horizontal overflow on all four steps.

## Next / backlog

### Waiting on input
- [ ] **Office metal calibration sheet**: add as a named target preset when the user shares geometry. If non-checkerboard, add a pattern detector and corresponding fixtures. Keep it out of the checkerboard geometry path.

### Recommended next steps
- [ ] Real-device validation on Firefox, Safari (macOS/iOS) and an Android phone over HTTPS; record browser-specific camera/capture notes.
- [ ] Physical validation of printed PDF and STL: print A4 on two printers, print STL on at least one FDM printer with a filament swap, verify flatness/detection and measured square size.
- [ ] Expand E2E coverage for alpha/crop/zoom/pan, test-photo aspect mismatch, exclude/re-solve outlier UI, confirm-on-geometry-change, clear-all, rename/delete in library.
- [ ] Optional: import calibration JSON (export exists) and "reset workspace" action in the UI (reducer action already supports it).
- [ ] Optional: stereo calibration workflow (two cameras, synchronised capture, `stereoCalibrate`, relative `R,t`) — separate feature, not in current scope.
- [ ] Optional: ChArUco / circle-grid / AprilGrid targets and partial-board visibility.
- [ ] Optional: hands-free capture tuning + E2E; richer real-time pose hints from a planar homography.
- [ ] Optional: test service-worker isolation in Firefox/Safari and document host-header alternatives per platform (Netlify/Cloudflare/nginx/GitHub Pages).

### Known caveats
- Service-worker isolation reloads the page once on a static host without headers; if SW is blocked (private mode / embedded webview) the app stays on the single-thread engine by design.
- Threaded builds require `SharedArrayBuffer`; no threaded WebKit testing was done in this session.
- 3D-printed plates can shrink slightly and need a flat, matte surface; use the measured square size for metric extrinsics.
- STL carries no colour; instructions in the UI explain the two-colour workflow.
- 3D files are not rendered with a mesh viewer in-app; the preview is a styled 2D projection of the plate.
- PDF/STL generation and print scale are verified by parsed geometry and content tests, not by a physical printer in CI.

## Notes for the next agent
- Rebuild the WASM engine only if `scripts/opencv/opencv_js.config.py` or the build scripts change (`npm run opencv:build`; needs Docker or Podman).
- E2E tests run against `dist/`; `npm run build` first and pass `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium` if Playwright's bundled browser is not installed.
- The fake-camera Y4M is derived from `public/demo/view-16.jpg`; regenerate it with `scripts/fixtures/make_fake_camera.py` if demo images change.
