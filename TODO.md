# TODO / progress log

_Last updated: 2027-01-01_

Legend: `[x]` done and covered by tests or verified manually; `[ ]` not done / next.

## Done

### Foundation and tooling
- [x] React 19 + TypeScript + Rsbuild 2 + Tailwind CSS v4; no Geti UI.
- [x] Rstest for unit/component tests (no Vitest) and Rstest + `@rstest/playwright` for E2E (no `@playwright/test` runner).
- [x] Rslint flat config with TypeScript, React, hooks and jsx-a11y presets; `npm run lint` passes.
- [x] Self-hosted variable fonts (Space Grotesk, JetBrains Mono) and a shared Tailwind design-token/primitive layer.
- [x] Navy and cyan palette, drafting grid, bracketed panels, ruled preview wells, visible checkbox marks and sentence-case controls.
- [x] Workflow navigation uses the Camera Calibration Lab wordmark to return home. On narrow screens the four steps have their own row below the wordmark and Library. Camera settings sit directly beside the picker, followed by resolution and frame rate.
- [x] `README.md`, `AGENTS.md`, `TODO.md`.

### OpenCV WebAssembly
- [x] Dockerfile + build script for OpenCV 4.13.0, pinned `emscripten/emsdk:4.0.7`, custom export whitelist.
- [x] Both `single` and `threaded` (pthreads) variants compiled manually; artifacts + manifest SHA-256 under `public/opencv/4.13.0/`.
- [x] Confirmed exports in both variants: `findChessboardCorners`, `cornerSubPix`, `calibrateCameraExtended`, `undistort`, `getOptimalNewCameraMatrix`, `initUndistortRectifyMap`, `remap`, `Rodrigues`, helpers.
- [x] Rebuilt both variants with OpenCV's `objdetect` aruco APIs: `getPredefinedDictionary`, `DICT_APRILTAG_36h11`, `CharucoBoard`/`CharucoDetector`/params, `generateImage`, `matchImagePoints`.
- [x] `cv.undistort` for stills; cached `initUndistortRectifyMap` + `remap` for live video.
- [x] Comlink-exposed classic vision worker; ImageBitmap transfer; manual Mat cleanup; cancel by worker termination; generation-guarded client.
- [x] Automatic engine choice: threaded when cross-origin isolated, single otherwise; fallback to single if threaded init fails or times out (15 s guard for hung pthread startup).
- [x] Optional production service worker (`public/sw.js`) adds COOP/COEP + CORP to document **and every script/subresource**; one-time reload loop guard; threaded engine verified through it, including live remapping.
- [x] `rsbuild.config.ts` sends COOP/COEP/CORP headers on every dev and preview response, so `npm run dev` and `npm run preview` select the threaded engine with no env flag (manual header + browser verification done).

### Targets / sheets
- [x] Named board presets with save, update, load and delete, 7 × 8 ChArUco CORE One template, persisted print settings and confirmation before replacing incompatible photos.
- [x] Prusa CORE One printer bed preset (250 × 220 mm), including fit checks and selection retention between steps.
- [x] Shared target geometry: checkerboard (inner corners, squares, mm dimensions, parity) and ChArUco (`TargetSpec` union: squares, square size, marker size, AprilTag 36h11 dictionary, validation, presets for both target types).
- [x] PDF sheets (A4 / US Letter, portrait/landscape, quiet border, 100 mm ruler, fit validation, captions): vector checkerboards and OpenCV-rendered ChArUco boards (256 px/square).
- [x] Binary STL: substrate + raised pads, combined/base/pads parts, border/thickness/relief controls, inverted parity (checkerboard), bed presets + rotation-aware fit warning, closed-mesh validation. ChArUco STL merges the OpenCV-rendered binary pattern into raised rectangles (requires 75% marker ratio; UI offers a one-click fix).
- [x] PrusaSlicer 2-color 3MF export: base on extruder 1, raised pattern on extruder 2 (per-volume `Slic3r_PE_model.config` assignments), verified with PrusaSlicer CLI slicing two filaments with a tool change.
- [x] Target print card with a 2D paper / 3D printer toggle, combined options + preview in one distinct card per mode, and compact sizing guidance explaining when to add rows/columns or enlarge squares; interactive React Three Fiber plate preview (drag, arrow keys, reset); collapsed 3D printing notes.
- [x] Target-type switch (Checkerboard ↔ ChArUco) and geometry change with existing photos prompt and clear captures/current solve after confirmation.
- [x] Default target adjusted to 8 × 5 corners / 20 mm so the default A4 sheet and 256 mm bed fit.

### Capture
- [x] Camera permission flow, device enumeration after permission, preferred/last-used camera auto-connect, camera picker, reconnect, hot-plug handling, tailored error states (denied / busy / missing / insecure / unsupported).
- [x] `ImageCapture.takePhoto` with canvas fallback; still capture at available resolution.
- [x] Live preview overlay via worker detection (checkerboard grid + 40 corners; ChArUco corner dots), throttled/dropped frames.
- [x] Hands-free auto capture (stability + novelty + cooldown) and Space-bar shutter.
- [x] Multi-file upload + drag/drop, EXIF orientation, canonical working-frame normalisation, mixed-aspect rejection.
- [x] Sharpness / exposure metrics and warnings, quality notes in review, coverage heatmap and pose-variety hints.
- [x] Wrapping photo grid in Capture, individual review, removal and clear-all confirmation. Calibrate opens with actual thumbnails and has a separate Coverage view.
- [x] Single camera picker, live resolution and frame rate, camera-specific image controls and per-camera settings retained across steps until reload. Engine variant remains available to automated tests without a visible badge.
- [x] Capture shows the selected pattern and dimensions above the camera controls, with **Change sheet** linking back to Sheet.
- [x] Bundled synthetic demo sets with known ground truth: 18 checkerboard views and 16 ChArUco (AprilTag 36h11) views, loadable from the empty Capture state.

### Calibration
- [x] Standard (5) and rational (8) distortion models.
- [x] `calibrateCameraExtended` solve with RMS, per-view errors, standard deviations, intrinsics, FOV, extrinsics table. ChArUco object points come from `CharucoBoard.matchImagePoints` using detected IDs, so partial views contribute only detected corners.
- [x] Quality warnings (view count, RMS, outlier candidates, focal plausibility, principal point, little tilt, rational overfit risk).
- [x] Include/exclude views, outlier marking, re-solve, stale-result fingerprint banner.
- [x] World-reference pinning with camera-in-board-frame pose, plus clearer help text on what pinning is for (fixed camera/fixture, multi-camera registration, rig datum), when undistortion does not need it, and the single-view out-of-plane accuracy caveat. Mirrored in the home math explainer.
- [x] Rename, JSON export/copy, in-place library updates, solution persisted in IndexedDB.
- [x] Calibration cancel/recover.

### Compare / library
- [x] Interactive corner map for included photos, with a single-photo view for checking detections.
- [x] Draggable reveal or side-by-side original vs undistorted for calibration photo, uploaded test photo, or live camera.
- [x] Alpha, valid-pixel crop, synchronised zoom/pan, PNG download.
- [x] Live camera in Compare with map caching, 1280 px processing cap and frame dropping.
- [x] Saved calibration picker; library dialog with rename, compare, export, delete confirmation.
- [x] **Use this calibration in your code** panel on Compare: generated Python/OpenCV, TypeScript/OpenCV.js and C++/OpenCV snippets for undistorting an image or using the pinned camera pose, with full-precision K/D/frame/alpha embedding, K scaling helper, Prism syntax highlighting in the app theme, copy and download (`.py`/`.ts`/`.cpp`). Crop is intentionally left out to keep the examples simple.
- [x] Workspace/library persistence across reloads (IndexedDB), quotas surfaced as a warning.

### Landing page
- [x] Hero page shown on every fresh load/refresh; CTA enters the workbench with the saved workspace restored.
- [x] Draggable/keyboard-accessible before/after slider using the synthetic stock scene (`test-scene.jpg` partially clipped over the undistorted `test-scene-undistorted.jpg` rendered from the demo ground-truth camera model).
- [x] **Start camera calibration**, four-step overview, animated comparison chart with reduced-motion support and optional math details.
- [x] On-demand interactive 3D camera and sheet with selectable corners, synchronised simulated image, four projection controls and live KaTeX calculations. The camera view and math work without WebGL 2.
- [x] Show the checkerboard and paper margin on the 3D image plane at the ideal pinhole projection.
- [x] Place a smaller rotated 8 × 5 inner-corner sheet near the upper-left edge of the homepage chart to show barrel distortion.
- [x] Workbench noise pass: simplified step bar labels, target print card header, capture guidance/checks, calibration setup/copy, result panels, compare controls and library metadata; removed duplicate technical explainer panels and fingerprint jargon.
- [x] Camera access on request for new visitors, import progress and cancellation, visible photo removal, automatic review of uploads, shared loading/retry UI and outdated calibration guard in Compare.
- [x] Load print tools on demand, retain print settings between dialog opens, commit numeric edits on blur/Enter and support keyboard selection and panning.
- [x] Sheet → Capture → Calibrate → Compare. The Sheet page includes optional printing, presets and custom dimensions. Existing sheets can go straight to Capture. Saved workspaces resume their last step.
- [x] Extended the deep-navy optical-bench theme to all workbench pages (Capture, Calibrate, Compare, dialogs, loading) with cyan accents, corner brackets and dark preview wells; fixed inherited text contrast in the dark scope.
- [x] Published agent resources: `public/llms.txt` plus one Agent Skill at `public/skills/camera-calibration-lab/SKILL.md`, explaining when and how to use the app and how to apply the exported calibration in code. The welcome page shows a compact **For AI agents** prompt field (“Read the Camera Calibration Lab skill at …”) linking to the published skill (URL from `window.location`) with an attached copy button that copies the prompt; no extra homepage section.

### Component architecture
- [x] React component refactor: feature state grouped into cohesive hooks (`useTargetPlanner`, `useCapture`, `useCompare`, `useCalibrate`, `useOrbitView`, `useAppShell`), large pages split into small same-file subcomponents, and shared `ChoiceCard`, `SegmentedControl` and `Disclosure` primitives added to `src/components/ui/` with `tailwind-variants`.
- [x] Merged `src/domain/` into feature folders: `features/targets/target.ts`, `features/capture/capture.ts`, `features/calibrate/calibration.ts`, plus shared `features/engine.ts` and `features/workspace.ts`.
- [x] Added page-level `ErrorBoundary` fallbacks and consolidated duplicated number formatting, frame scaling and error-message helpers into `src/lib/format.ts`, `src/lib/images.ts` and `src/lib/errors.ts`.

### Verification
- [x] 86 Rstest unit/component tests (projection example, math, valid crops, quality, workspace, checkerboard + ChArUco validation, ChArUco pattern→rectangles, sheets/PDF/STL, pose, summary, calibration snippets, syntax highlighting, Compare code panel, homepage agent link field, UI primitives).
- [x] 12 E2E browser tests: interactive explainer, board presets, landing page + published agent resources, full checkerboard demo flow + code panel + pinned pose + persistence, ChArUco target rendering + PDF/STL downloads + 16-photo demo calibration + compare, explicit-header threaded solve, service-worker isolation + threaded engine, fake-camera permission/capture/upload, PDF/STL downloads, live detection + capture, still/live compare, threaded live remap through the SW.
- [x] Typecheck, lint and production build pass. Mobile (390 × 844) manual smoke check shows no horizontal overflow on all four steps.
- [x] GitHub Actions CI (typecheck, lint, unit/component tests, build, Playwright E2E) and GitHub Pages deployment after successful `main` CI runs, targeting `https://camera-calibration.markredeman.nl`; repository Pages setup documented in `README.md`.

## Next / backlog

### Waiting on input
- [ ] **Office metal calibration sheet**: add as a named target preset when the user shares geometry. If it is ChArUco or a checkerboard it can reuse the existing full-view/partial-view pipeline; other patterns need a new detector and fixtures.

### Recommended next steps
- [ ] Real-device validation on Firefox, Safari (macOS/iOS) and an Android phone over HTTPS; record browser-specific camera/capture notes.
- [ ] Physical validation of printed PDF and STL: print A4 checkerboard and ChArUco sheets on two printers, print STL plates on at least one FDM printer with a filament swap, verify flatness/detection and measured square size.
- [ ] Expand E2E coverage for alpha/crop/zoom/pan, test-photo aspect mismatch, exclude/re-solve outlier UI, confirm-on-geometry-change, clear-all, rename/delete in library.
- [ ] Optional: import calibration JSON (export exists) and "reset workspace" action in the UI (reducer action already supports it).
- [ ] Optional: stereo calibration workflow (two cameras, synchronised capture, `stereoCalibrate`, relative `R,t`) — separate feature, not in current scope.
- [ ] Optional: circle-grid / AprilGrid targets, other AprilTag families, and configurable ChArUco marker IDs.
- [ ] Optional: hands-free capture tuning + E2E; richer real-time pose hints from a planar homography.
- [ ] Optional: test service-worker isolation in Firefox/Safari and document host-header alternatives per platform (Netlify/Cloudflare/nginx/GitHub Pages).

### Known caveats
- Service-worker isolation reloads the page once on a static host without headers; if SW is blocked (private mode / embedded webview) the app stays on the single-thread engine by design.
- Threaded builds require `SharedArrayBuffer`; no threaded WebKit testing was done in this session.
- 3D-printed plates can shrink slightly and need a flat, matte surface; use the measured square size for metric extrinsics.
- STL carries no colour; instructions in the UI explain the two-colour workflow. ChArUco STL generation is limited to the 75% marker ratio (PDF has no such restriction).
- PDF/STL generation and print scale are verified by parsed geometry and content tests, not by a physical printer in CI.

## Notes for the next agent
- Rebuild the WASM engine only if `scripts/opencv/opencv_js.config.py` or the build scripts change (`npm run opencv:build`; needs Docker or Podman).
- E2E tests run against `dist/`; `npm run build` first and pass `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium` if Playwright's bundled browser is not installed.
- The fake-camera Y4M is derived from `public/demo/view-16.jpg`; regenerate it with `scripts/fixtures/make_fake_camera.py` if demo images change.
- Regenerate ChArUco demo assets with `scripts/fixtures/generate_charuco_demo.py`; ground truth is in `tests/fixtures/demo-charuco/ground-truth.json` (16 views, recovered RMS ≈ 0.21 px).
