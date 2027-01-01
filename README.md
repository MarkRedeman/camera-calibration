# Camera Calibration Lab

An interactive, browser-only camera calibration workbench built with **React 19, Rsbuild 2, Tailwind CSS v4, Comlink and OpenCV 4.13.0 compiled to WebAssembly**.

Photograph a printed checkerboard or ChArUco board (or load a bundled synthetic data set), solve the camera matrix, lens distortion and a rigid pose for every view, then watch barrel distortion straighten in a side-by-side **before / after** comparison. Everything runs locally: photos never leave the browser.

The whole app uses a **deep-navy optical bench** visual language: navy drafting surfaces, cyan signal accents, a two-scale drafting grid, cyan corner brackets on panels and dark ruled preview wells. Controls and headings use the newer sentence-case Space Grotesk treatment with soft rounded cards, pills and sentence-case buttons; JetBrains Mono is reserved for measurements, formulas and data. The shell stays chromeless with no header or footer.

## What it does

- **Checkerboard and ChArUco targets** — classic checkerboards for simplicity, or ChArUco boards with **AprilTag 36h11** markers for partial views, glare tolerance and unambiguous corner IDs. One geometry model drives both a **PDF sheet** (with a 100 mm scale ruler) and binary **STL** plates for FDM printers (combined plate, or separate substrate and raised pads for multi-material workflows), plus a **PrusaSlicer 2-color 3MF** project.
- **Guided capture** — camera permission and device detection, automatic connection to the preferred camera, live board-detection overlay, frame-coverage and pose-variety feedback, measured sharpness/exposure hints, Space-bar shutter, optional hands-free capture, multi-file upload and drag-and-drop. ChArUco photos only need at least six detected corners, so part of the board may sit outside the frame.
- **Calibration** — standard 5-coefficient and rational 8-coefficient distortion models, RMS reprojection error, per-view errors with outlier hints, include/exclude and re-solve, stale-result detection, optional world-reference pin.
- **Results** — camera matrix, distortion coefficients, pinhole field of view, per-view board pose in camera coordinates (`rvec`, `tvec`, `R`), the inverse camera pose in board coordinates, distance and tilt. Copy or export the complete result as versioned JSON.
- **Comparison** — `cv.undistort` for stills and cached undistortion maps with `cv.remap` for live video, side by side with synchronised zoom/pan, alpha, valid-pixel crop and PNG download.
- **Welcome page** — a focused overview with a draggable before/after demo scene built from the synthetic stock image (`public/demo/test-scene.jpg` vs `test-scene-undistorted.jpg`), a short three-step summary, **Open the workbench** and **Print calibration sheet** actions. The target planner (checkerboard / ChArUco geometry, presets, PDF and STL downloads) opens as a modal from the welcome page or Capture's **Change** button because a sheet is made once and reused across cameras. Below the fold, an illustrated explainer covers the pinhole model, intrinsics, lens distortion, extrinsics and the reprojection-error solve. Every fresh load or refresh starts on the welcome page; clicking the CTA reopens the workbench with the saved workspace.
- **On-device library and persistence** — current workspace (including images) and saved calibrations live in IndexedDB. No account, no backend, no analytics.

## Quick start

Requirements: **Node.js 22.12+** (24+ recommended) and npm.

```bash
npm install
npm run dev
```

Open <http://127.0.0.1:3000>. Rsbuild sends the cross-origin isolation headers on every dev and preview response, so the page is isolated and selects the multi-threaded OpenCV engine by default. Camera capture works on `localhost` and `127.0.0.1` without HTTPS. To try the full workflow without a camera, open **Capture → Load 18 demo photos** (checkerboard, the default target: **8 × 5 inner corners and 20 mm squares**). For ChArUco, open the target planner with **Print calibration sheet**, choose that target type, then use **Load ChArUco demo photos**: 16 views of a **6 × 4 square** board with **30 mm squares and 22.5 mm AprilTag 36h11 markers**.

> The demo photos are synthetic, forward-distorted renders with known ground truth: `fx = fy = 1000 px`, `cx = 640`, `cy = 480` on a 1280 × 960 frame, with `k1 = -0.24, k2 = 0.07, p1 = 0.0012, p2 = -0.0008, k3 = -0.01`. The WASM solver recovers roughly `fx = 999.1`, `fy = 999.3`, `cx = 639.4`, `cy = 483.0` and an RMS error of about **0.15 px** on the checkerboard set, and about **0.21 px** on the ChArUco set.

Useful scripts:

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 3000 with COOP/COEP/CORP headers (threaded engine active) |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally with the same isolation headers |
| `npm run test` | 59 unit and component tests with Rstest |
| `npm run test:e2e` | Builds and runs 10 browser end-to-end tests |
| `npm run test:all` | Unit + end-to-end tests |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | Rslint |
| `npm run opencv:build` | Rebuild **both** OpenCV WebAssembly variants in a container |

For end-to-end tests, Rstest drives Playwright's Chromium. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium` to use an existing browser, or run `npx playwright install chromium` once.

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:e2e
```

## The workflow

### Target planner (modal)

Open **Print calibration sheet** on the welcome page or **Change** on Capture to open the target planner modal. Pick a target type and the geometry that is actually printed on the board. The chosen target geometry is stored with the workspace and reused for every calibration:

- **Checkerboard** — give **inner corner columns and rows** and the physical **square size**. OpenCV counts inner corners, not squares: an `8 × 5` corner board has `9 × 6` squares. The whole board must be visible in every photo.
- **ChArUco · AprilTag 36h11** — give the number of chessboard **square columns and rows**, the **square size** and the **marker size**. Markers sit inside the white squares and are numbered automatically from the AprilTag 36h11 dictionary. The Capture step only needs at least six interpolated ChArUco corners, so partially visible boards, rotation and some glare are tolerated. Keep markers between 20% and 95% of the square; 75% (for example 22.5 mm markers on 30 mm squares) is the default and the ratio required for STL output.

Both target types share the same print pipeline:

- **PDF** — A4 or US Letter, portrait or landscape, with quiet border, captions and a 100 mm ruler. Print at *100% / Actual size* (turn off “Fit to page”) and check the ruler with a real ruler. Checkerboards are drawn as vector squares; ChArUco boards are rendered by OpenCV at 512 px per square (including the exact AprilTag bits) and embedded as a high-resolution PNG. The generator refuses boards that do not fit rather than silently shrinking them. ChArUco PDFs work at any valid marker size.
- **STL** — a flat light substrate with the dark regions raised by a small relief. For checkerboards that means the dark squares (optionally inverted); for ChArUco it is the complete black pattern: dark squares, marker borders and marker bits. ChArUco STL output requires markers at **75% of the square size** so each AprilTag module lands exactly on the 32-cells-per-square printable grid; the UI offers a one-click “Use 75%” fix when the ratio differs. Use the combined STL with a filament swap at the substrate height, or print the separate base/pads parts on a multi-material printer. Use matte filaments, no ironing, and as much solid infill as practical so the plate stays flat.
- **PrusaSlicer 3MF** — a multi-material project that tells PrusaSlicer to print in 2 colors: the flat base goes on extruder 1 and the raised pattern on extruder 2. Open the downloaded `.3mf` in PrusaSlicer with a multi-extruder / MMU profile and assign your two filaments.
- The print card has a **2D / 3D toggle** so only the selected format and its live preview are shown. The 3D plate preview is interactive (drag or arrow keys to rotate) using React Three Fiber, and the 2D sheet preview shows the actual ChArUco pattern. STL output validates fit against common printer beds and suggests rotation when that helps.
- The geometry panel explains the sizing trade-off: more columns/rows add constraints for a stronger solve but enlarge the board and may push it off the page or bed; larger squares are easier to detect from farther away, and the printed size must be measured for metric poses.
- After printing in 3D, measure ten squares and enter the measured effective square size if you want metric extrinsics to account for filament shrinkage. Square size scales translations; it does not change the lens fit.

Quick presets: for checkerboards **A4 paper starter** (`8 × 5`, 20 mm), **Large print** (`10 × 7`, 20 mm) and **Compact plate** (`6 × 4`, 16 mm); for ChArUco **A4 ChArUco starter** (`6 × 4` squares, 30 mm, 22.5 mm markers), **Large ChArUco** (`8 × 5`, 25 mm, 18.75 mm) and **Compact ChArUco** (`5 × 4`, 20 mm, 15 mm). Switching target type or changing detection geometry with photos present asks for confirmation and clears the captures, because the detected points no longer match.

### 1. Capture

The Capture step shows a **Target in use** card with the active target’s name, type and geometry, plus a **Change** button that reopens the target planner modal. Detection uses that geometry and calibration uses the physical square size, so every captured photo is implicitly tied to the current target; changing target type or detection geometry clears captures after confirmation.

Opening the Capture step asks for camera permission. After permission is granted, the browser lists cameras, picks the last-used one (or the rear camera on phones when available) and connects automatically. Further visits auto-connect if permission persists. The camera picker switches devices; `devicechange` and stream errors are handled.

- 15–20 sharp photos work best. Tilt the board forward/back/left/right, rotate it and place it near every edge and corner of the frame, where distortion is strongest. Keep the whole checkerboard visible; ChArUco boards may run partly outside the frame.
- Live **hands-free capture** (optional) fires when two detections agree (steady board), the pose differs from existing views and a cool-down has elapsed.
- Files from disk can be added with **Add photos** or dropped onto the page. EXIF orientation is applied by `createImageBitmap`.
- All accepted views are normalised to one canonical working frame (long edge at most 1600 px, never upscaled) and must share the same aspect ratio. Images with a different aspect ratio are rejected with an explanation instead of being cropped silently. Originals are kept for comparison.
- Quality checks estimate mean luminance, clipped highlights/shadows and Laplacian variance. Checkerboard detection uses grayscale conversion, `findChessboardCorners` with adaptive thresholding and image normalisation, then `cornerSubPix`. ChArUco detection uses OpenCV's `CharucoDetector` with the AprilTag 36h11 dictionary; captures need at least six interpolated corners. For ChArUco the pose-variety chips fall back to generic close/distant/rotated hints because detected corner subsets are unordered; coverage still follows the detected points’ centroid.

### 2. Calibrate

- Object points come from the checkerboard grid, or from OpenCV's `CharucoBoard.matchImagePoints` using the detected corner IDs, so partial ChArUco views contribute only their detected corners.
- **Standard model:** `k1, k2, p1, p2, k3` — default for webcams, phones and C-mount lenses.
- **Rational model:** `k1, k2, p1, p2, k3, k4, k5, k6` — for wide/action lenses that still bend straight lines after the standard fit.
- Object points are `(col × squareSizeMm, row × squareSizeMm, 0)` in row-major order matching OpenCV's corner order. `calibrateCameraExtended` (OpenCV's Levenberg–Marquardt bundle adjustment) returns K, distortion, `rvecs`, `tvecs`, standard deviations and per-view RMS errors.
- At least 4 views are required to press Solve; fewer than 12 triggers guidance and fewer than 8 a stronger warning. RMS around 1 px or less is healthy, but coverage and tilt variety matter as much as the number.
- Excluding a view removes it from the next solve. A solve is tied to its inputs with a fingerprint; changing the model, square size, included views, target geometry or adding photos marks the current result **out of date** until re-solved. Changing inner-corner geometry clears the captured views (with confirmation) because their corner grids no longer match.
- Calibration is synchronous inside the WASM worker. **Cancel** terminates the worker so the blocking call can be abandoned; the engine restarts automatically.

**Extrinsics.** A single camera has no absolute world pose until a world frame is chosen. Each view therefore reports the board pose in camera coordinates, the transform that maps board points (mm) to camera coordinates: `rvec`, `tvec`, `R`. Its inverse is the camera pose relative to the board, with centre `C = −Rᵀt`. Pinning one view as the **world reference** gives a single camera extrinsic for that sheet placement. Pinning does not change the lens fit.

**Image size.** `calibration.imageSize` is the canonical working frame the intrinsics belong to. To use K with another resolution, scale using the pixel-centre convention (`x' = (x + 0.5) × s − 0.5`); distortion coefficients are dimensionless and do not change. The app does this automatically for previews, original photos and live frames.

### 3. Compare

- **Calibration photo** — any captured photo from the active calibration.
- **Test photo** — upload a fresh photo from the same camera and aspect ratio. A room or desk with straight edges makes the correction obvious. The bundled `public/demo/test-scene.jpg` is a distorted straight-line test scene and a good example to upload (choose it from the repository’s `public/demo/` folder).
- **Live camera** — compute undistortion maps once per alpha/size and remap each frame in the worker. Frames are dropped while the worker is busy.

Stills go through `cv.undistort` — the C++ function Python exposes as `cv2.undistort`. Live view uses `initUndistortRectifyMap` + `remap`. **Alpha** trades field of view for black borders (`0` keeps as much of the frame as possible; `1` keeps every source pixel), and **crop to valid pixels** trims the output to the largest fully valid rectangle. Zoom and pan are synchronised between both panes.

## OpenCV WebAssembly

The binaries are custom builds of **OpenCV 4.13.0** made with the pinned Emscripten SDK (`emscripten/emsdk:4.0.7`) inside a container. They live in `public/opencv/4.13.0/`:

```text
public/opencv/4.13.0/
  manifest.json
  single/    opencv.js  opencv_js.js  opencv_js.wasm   (≈ 2.9 MB wasm)
  threaded/  opencv.js  opencv_js.js  opencv_js.wasm   (≈ 3.0 MB wasm, pthreads)
```

The build is defined by `scripts/opencv/`:

- `opencv_js.config.py` — the export whitelist. Only what the app needs is exposed: `cvtColor`, `Laplacian`, `cornerSubPix`, `findChessboardCorners`, `calibrateCameraExtended`, `getOptimalNewCameraMatrix`, `initUndistortRectifyMap`, `remap`, `undistort`, plus `getPredefinedDictionary` and the ChArUco/AprilTag classes (`CharucoBoard`, `CharucoDetector`, `CharucoParameters`, `DetectorParameters`, `RefineParameters`).
- `Dockerfile` — clones OpenCV 4.13.0, patches the removed `DEMANGLE_SUPPORT` flag, builds with `build_js.py --build_wasm --disable_single_file --build_flags="-s ENVIRONMENT=web,worker"`, adding `--threads` for the threaded variant.
- `build.sh` — builds one or both variants and writes `manifest.json` with hashes. It uses Docker when available, otherwise Podman; override the auto-detection with `CONTAINER_RUNTIME=podman` or `CONTAINER_RUNTIME=docker`.

```bash
npm run opencv:build            # both variants
npm run opencv:build:single
npm run opencv:build:threaded
```

Rebuild after changing the whitelist. `opencv.js` is an OpenCV UMD bundle and is intentionally loaded inside a **classic Comlink worker** with `importScripts`, not imported as an ES module. Our worker passes `locateFile` and `mainScriptUrlOrBlob` so Emscripten finds its `.wasm` and pthread helpers beside the JS.

### Engine selection and cross-origin isolation

Threads need `SharedArrayBuffer`, which browsers expose to cross-origin isolated documents. At startup the client picks:

- **threaded** when `crossOriginIsolated && typeof SharedArrayBuffer === 'function'`,
- **single** otherwise,
- and falls back to **single** if the threaded engine fails to initialise or does not start within 15 seconds (a blocked pthread worker can otherwise hang without an error).

Both variants are numerically equivalent; the threaded build is typically two to four times faster on the calibration solve when several cores are available.

**Host headers (recommended when you control the server).** `rsbuild.config.ts` already sends all three headers from `npm run dev` and `npm run preview`, and `npm run dev` therefore selects the threaded engine without any extra flag. For any other host, send these on the document **and on every script**, because dedicated workers do not inherit COEP from the page:

```http
# document
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
Cross-Origin-Resource-Policy: same-origin

# all scripts, workers, wasm and other same-origin assets
Cross-Origin-Embedder-Policy: require-corp
Cross-Origin-Resource-Policy: same-origin
```

**Static hosts without header support.** The production build includes `public/sw.js`. On a non-isolated first load the app registers it after a short delay; the worker adds COOP/COEP to navigation responses and COEP/CORP to every same-origin subresource, claims the page, and the app reloads **once**. If isolation succeeds, the threaded engine is selected; if the service worker is blocked or the browser refuses the reload, a session flag prevents further reloads and the single-thread engine remains fully usable. The worker never caches — every response is fetched fresh. It is never registered in development (`NODE_ENV !== 'production'`), because the Rsbuild dev and preview servers already send the headers.

For iPhone/LAN testing over a non-localhost origin, serve over HTTPS.

## Privacy and browser support

- No network requests beyond loading the app and its same-origin assets (including the demo files). No telemetry, fonts or scripts from third parties.
- All computation happens in your browser, including image decoding, corner detection, calibration and undistortion.
- Camera access requires a secure context (HTTPS or localhost) and a user gesture on first visit.
- Targets current desktop and mobile Chromium, Firefox and Safari. `ImageCapture.takePhoto` is used where available with a canvas-frame fallback elsewhere. `SharedArrayBuffer`, service workers and `OffscreenCanvas` are feature-detected.
- Workspace data (photos as Blobs, target, solve, library) is stored in IndexedDB on this origin. Last-used camera id is kept in localStorage; two small sessionStorage flags guard the optional isolation reload. Clearing site data resets everything.

## Project layout

```text
scripts/
  opencv/              Dockerfile, whitelist, build + manifest scripts
  fixtures/            Synthetic checkerboard + ChArUco demo sets and fake-camera Y4M generators
public/
  opencv/4.13.0/       Compiled WASM engines + manifest
  demo/                18 checkerboard demo photos, original + undistorted test scene, manifest
  demo-charuco/        16 ChArUco (AprilTag 36h11) demo photos + manifest
  sw.js                Optional COOP/COEP service worker
src/
  app/                 Workspace context/reducer and staleness logic
  components/          Shared composable UI primitives and app chrome
  features/
    engine.ts          Shared worker RPC/result types
    workspace.ts       Persisted workspace and reducer action types
    home/              Welcome page hero, target planner, three-step overview, slider and math explainer
    targets/           Target geometry/types, presets, PDF/STL options, previews and target planner dialog
    capture/           Capture types, camera hook, live detection, pose/coverage helpers, Capture step
    calibrate/         Calibration types, solve UI, intrinsics, per-view errors, extrinsics, warnings
    compare/           Still/live before-after comparison
    library/           Saved calibrations dialog
  lib/
    opencv/            Comlink client, engine hook, optional isolation
    calibration/       Math, quality rules, fingerprint, solve service, export
    sheets/            Geometry, PDF, STL writer/parser
    camera/            CameraController and error mapping
    images.ts, capturePipeline.ts, storage/db.ts, download.ts, useObjectUrl.ts
  workers/vision.worker.ts   Comlink API + all OpenCV calls
tests/
  unit/                Rstest + jsdom/Testing Library tests
  e2e/                 Rstest + @rstest/playwright browser tests
  fixtures/            Demo ground truth and fake-camera clip
```

## Testing

```bash
npm run typecheck
npm run lint
npm test
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:e2e
```

- **Unit tests (59)** cover rotation/pose math, camera-matrix scaling, calibration quality warnings, workspace state transitions and staleness, sheet geometry, PDF layout, STL closure and bounds, capture pose/coverage helpers and UI primitives.
- **Browser tests (10)** drive the production build in Chromium: landing page content, image loading, keyboard-operable comparison slider, welcome page after refresh, workbench entry and persistence; full checkerboard demo workflow; **ChArUco target rendering, PDF/STL downloads, AprilTag demo capture, calibration and compare**; threaded-engine selection with explicit headers; the service-worker isolation path; target downloads; camera permission + capture; live checkerboard detection/capture; still compare/download; live remapped compare; and threaded live remapping through the service worker.
- Synthetic fixtures with known ground truth live in `tests/fixtures/demo/ground-truth.json` and `tests/fixtures/demo-charuco/ground-truth.json` (generated by `scripts/fixtures/generate_demo.py` and `generate_charuco_demo.py`; Python 3 with `numpy` + `opencv-python-headless` including aruco). `scripts/fixtures/make_fake_camera.py` turns a demo view into the looping 640 × 480 Y4M clip used by the fake-camera tests.

## Known limitations and roadmap

- **Monocular only.** Stereo calibration (relative `R, t` between two cameras with synchronised capture) is not implemented. True fisheye lenses need OpenCV's fisheye model and are out of scope.
- **Target patterns.** Checkerboards and ChArUco boards with AprilTag 36h11 markers are supported. Other marker families, circle grids and AprilGrids are not implemented yet. The target/detector boundary is the extension point for the office **metal calibration sheet** once its geometry and pattern are known.
- **ChArUco STL coverage.** 3D-printed ChArUco plates require the 75% marker ratio; printed PDF ChArUco sheets work at any valid marker size.
- **3D-printed colour.** STL has no colour. The combined file is designed for a filament change at the substrate height (instructions are shown in the target planner); multi-material users can print the separate base and pads files, or use the PrusaSlicer 2-color 3MF (base = extruder 1, raised pattern = extruder 2).
- **Calibration applies to one optical setup.** Re-calibrate after changing camera, lens, zoom, focus mode, stabilisation, aspect ratio or resolution class. Some phone browsers deliver pre-corrected frames.
- **Live thread performance** depends on cores and device thermals; frames are intentionally dropped when the worker is busy.

See [TODO.md](./TODO.md) for the current progress log and next steps.

## Third-party notices

OpenCV is Apache-2.0; Emscripten is MIT; React, Rsbuild, Tailwind CSS, Comlink, pdf-lib and the testing tools retain their respective licenses. OpenCV and Emscripten source are fetched only during the containerised WASM build. This repository has no chosen license yet; add one before distributing.
