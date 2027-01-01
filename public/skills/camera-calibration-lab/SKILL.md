---
name: camera-calibration-lab
description: Operate the Camera Calibration Lab browser app to calibrate a camera or lens, recover intrinsics and remove lens distortion, print or choose a checkerboard/ChArUco sheet, compare undistorted output and export calibration JSON. Use when asked to calibrate a webcam, phone or C-mount lens in the browser, undistort photos or video, create or print a calibration checkerboard or ChArUco sheet, test OpenCV calibration with demo data, or guide a user through browser OpenCV calibration.
---

# Camera Calibration Lab

## Overview

Camera Calibration Lab (https://camera-calibration.markredeman.nl) is a browser-only workbench built on OpenCV 4.13.0 compiled to WebAssembly. It goes Sheet → Capture → Calibrate → Compare and exports a versioned calibration JSON (`schemaVersion: 1`). All processing happens in the browser; photos, workspace and saved calibrations stay on the device (IndexedDB/localStorage) and are never uploaded.

## When to use

- Calibrating a webcam, phone camera or C-mount lens in a browser without installing OpenCV.
- Producing intrinsics/distortion JSON for Python/OpenCV, TypeScript/OpenCV.js or C++/OpenCV code.
- Checking distortion visually on photos or live video.
- Creating a printable PDF or 3D-printable STL/3MF calibration target.
- Guiding a non-technical user through calibration and collecting the JSON.

## When not to use

- Fisheye lenses (OpenCV fisheye model is out of scope; only standard 5-coefficient and rational 8-coefficient pinhole distortion are supported).
- Stereo or multi-camera relative calibration (not implemented). Separate cameras can be calibrated independently and registered via a common pinned board placement.
- Non-planar targets, circle grids, AprilGrid or non-36h11 marker dictionaries (unsupported).
- Metrology-grade rig calibration without independent validation.
- Server-side jobs; there is no API or cloud storage.

## How to use the app

The production URL is https://camera-calibration.markredeman.nl. Local development runs at http://127.0.0.1:3000. Both need a secure context for camera access; file upload works without a camera.

1. **Open the workbench.** On the welcome page, click **Start camera calibration**. The steps are Sheet, Capture, Calibrate, Compare, with Library at the end of the step bar.
2. **Sheet.** Choose **Checkerboard** or **ChArUco · AprilTag 36h11**, pick a preset or open **Custom sheet dimensions**. Defaults are checkerboard 8 × 5 inner corners at 20 mm, and ChArUco 6 × 4 squares at 30 mm with 22.5 mm markers (75% ratio, required for STL). For paper, use **Print calibration sheet** / **Download PDF sheet**, print at 100% or Actual size and verify the 100 mm ruler. For a plate, switch to **3D · Printer** and download STL or PrusaSlicer 3MF. Click **Continue to capture**.
3. **Capture.** Click **Enable camera** or **Add photos** (drag-and-drop also works). With no photos, **Load 18 demo photos** (checkerboard) or **Load ChArUco demo photos** loads bundled synthetic data. Take 15–20 sharp photos (4 minimum, fewer than 8 warns):
   - Keep the whole checkerboard visible in every photo; ChArUco may be partly out of frame but needs at least 6 detected corners.
   - Lock focus, exposure, zoom, resolution and aspect ratio; only move or tilt the board if the camera is fixed. Vary tilts, distance and frame position, including the edges and corners.
   - Watch **Capture progress** and **Frame coverage**; use **Capture photo** (or Space) or optional **Hands-free capture**. Accepted photos are normalised to one canonical frame (long edge ≤ 1600 px, never upscaled); different aspect ratios are rejected.
   - Click **Continue to calibration** when ready.
4. **Calibrate.** Pick a **Distortion model**: **Standard** (`k1, k2, p1, p2, k3`, recommended) or **Rational** (`k1, k2, p1, p2, k3, k4, k5, k6`, only if edges stay curved after a Standard fit and you have plenty of edge/corner views). Click **Run calibration**. Check the RMS reprojection error (aim for about 1 px or less), quality warnings and per-view reprojection error; use **Exclude**/**Include** to drop bad views and re-solve with **Update calibration**. Use **Pin** on a view (aria-label "Pin view as world reference") only if a fixed world frame is needed; pinning does not change the lens fit.
5. **Export.** Click **Export JSON** or **Copy JSON** on Calibrate, or **Export** for a saved result in **Library**. The file is `<name>-calibration.json`, `schemaVersion: 1`.
6. **Compare.** Test the result on **Calibration photo**, **Test photo** (**Choose photo**; use the bundled distorted test scene) or **Live camera**. Adjust **Field of view** (alpha, 0 = zoom in to avoid black borders, 1 = full view) and **Crop to valid pixels**. **Download undistorted** saves a PNG. The Compare page also shows copyable Python/OpenCV, TypeScript/OpenCV.js and C++/OpenCV examples for undistorting an image and using the pinned pose.
7. **Library.** Saved calibrations persist in this browser. **Compare** opens one for comparison, **Export** downloads its JSON, **Delete** removes it from the library (photos are kept).

## Working with a human vs driving a browser

- **If you control a browser:** start at the app URL. Verify the app works by clicking **Start camera calibration** → **Continue to capture** → **Load 18 demo photos** → **Continue to calibration** → **Run calibration**; RMS should be about 0.15 px for the checkerboard set (about 0.21 px for ChArUco). Drive the steps with the labels above, and export JSON or read the values from the verification UI. On first load at a static host, a service worker may reload the page once to enable cross-origin isolation; wait for it before clicking. If you upload photos with file inputs, use the bundled demo images or user-supplied files in the same aspect ratio.
- **If a human is driving:** give concise step-by-step instructions in order: Sheet (print at 100% / Actual size, verify the 100 mm ruler, or enter the dimensions of the sheet they already have) → Capture (15–20 photos, checklist above) → Calibrate (**Run calibration**) → Compare → **Export JSON**. Ask them to upload or paste the exported JSON. Keep instructions concrete and do not ask them to share photos unless needed for diagnosis.

## Key facts and gotchas

- **Units and frame:** tvec and camera centres are in millimetres, rvec in radians. `imageSize` is the canonical frame K belongs to; for another resolution scale K with the pixel-centre convention `x' = (x + 0.5) * s - 0.5` and leave distortion coefficients unchanged. Mixed aspect ratios are rejected within 1%; `calibration.imageSize` may be smaller than the original photo (long edge ≤ 1600 px).
- **Board geometry:** checkerboard dimensions are inner corners, not squares (8 × 5 corners = 9 × 6 squares); object points are `(col × squareSizeMm, row × squareSizeMm, 0)`. Changing only checkerboard square size keeps photos and rescales translations on re-solve; changing the grid or any ChArUco geometry clears captures after confirmation.
- **Distortion models:** standard has 5 coefficients, rational has 8 (calibrated with `CALIB_RATIONAL_MODEL`). Assigning a model, changing included views, square size, target or adding photos marks the result out of date (fingerprint-based) until re-solved.
- **RMS is a fit metric:** it measures pixel agreement between predicted and detected corners, not ground-truth accuracy. Still inspect Compare for straight lines. Rational overfits more easily with few views.
- **Extrinsics and pinning:** rvec/tvec are the board pose in camera coordinates (`X_cam = R * X_board + t`); camera centre in board/world frame is `C = -R^T t`. Pinning a view fixes a world frame for that sheet placement and gives one camera extrinsic `[R^T | -R^T t]`; out-of-plane distance from a single photo is the least certain component. Undistortion never needs the pin.
- **Local-only persistence:** photos, sheet settings and library are in IndexedDB; named boards and last camera in localStorage. Clearing site data deletes everything. Exported JSON is the portable artifact. Never claim photos are uploaded anywhere.
- **Demo data:** checkerboard demo has 18 views of an 8 × 5 / 20 mm board; ChArUco demo has 16 views of a 6 × 4 / 30 mm board with 22.5 mm markers. Ground truth is `fx = fy = 1000 px`, `cx = 640`, `cy = 480` on 1280 × 960, `k1 = -0.24, k2 = 0.07, p1 = 0.0012, p2 = -0.0008, k3 = -0.01`.
- **One optical setup:** recalibrate after changing camera, lens, zoom, focus mode, stabilisation, resolution class or aspect ratio. Some phone browsers deliver pre-corrected frames.

## What to hand back

- The exported calibration JSON (or its path), plus the key metrics: target and model, `imageSize`, `fx`/`fy`/`cx`/`cy`, distortion coefficients, RMS reprojection error, views included/excluded, warnings, and whether a reference view is pinned.
- The practical usage notes: which frame size the intrinsics belong to, how to scale K for other resolutions, and whether undistortion needs the pinned pose (it does not).
- Honest caveats: RMS is a fit to detected corners, not ground-truth accuracy; single-view extrinsics are least certain out of plane; the calibration applies only to the same optical setup. Do not overstate accuracy.

## Applying the result in code

- The JSON (`schemaVersion: 1`) stores `cameraMatrix` (row-major 3 × 3), `distortionCoefficients`, `distortionModel`, `imageSize`, `target`, `views` (each with `rvec`, `tvec`, `rotation`, `cameraCenter`), `referenceViewId` and quality metrics.
- Scale K when the target image differs from `imageSize` (same aspect ratio, 1% tolerance): `sx = newWidth / imageSize.width`, `sy = newHeight / imageSize.height`, `fx *= sx`, `fy *= sy`, `cx = (cx + 0.5) * sx - 0.5`, `cy = (cy + 0.5) * sy - 0.5`. Never scale D.
- Undistort stills with `getOptimalNewCameraMatrix(K, D, size, alpha, size)` then `undistort(..., newK)`; for video use `initUndistortRectifyMap` once and `remap` per frame. Pass all 8 coefficients for the rational model — `CALIB_RATIONAL_MODEL` is only a `calibrateCamera` flag. The app's **Crop to valid pixels** is the largest fully valid rectangle scanned from the remap maps, which can differ slightly from OpenCV's ROI.
- `rvec`/`tvec` map board → camera (`X_cam = R * X_board + t`), tvec in mm and rvec in radians. Camera pose in the board/world frame is rotation `R^T` and centre `C = -R^T t`. With a pinned reference, project sheet-plane points (mm, z = 0) with `projectPoints(points, rvec, tvec, K, D)`; for undistorted pixels use `newK` (and `undistortPoints` with `P=newK` when starting from original pixels).
- Python/OpenCV, TypeScript/OpenCV.js and C++/OpenCV snippets for both undistortion and the pinned pose are generated from the active calibration on the Compare page (**Use this calibration in your code**); the app's OpenCV.js build exposes `getOptimalNewCameraMatrix`, which some stock builds do not.
