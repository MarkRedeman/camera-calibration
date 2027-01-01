# Camera Calibration

Camera Calibration helps you measure lens distortion and straighten photos and live video. Take a series of pictures of a printed pattern, check the correction side by side, and save the calibration for use in your own projects.

**[Open Camera Calibration](https://camera-calibration.markredeman.nl/)**

| Before calibration | After correction |
| --- | --- |
| ![A tilted checkerboard on a blue chart with grid lines that bow near the edges](public/demo/test-scene.jpg) | ![The same checkerboard and chart with straight grid lines](public/demo/test-scene-undistorted.jpg) |

## Try it without a camera

Drag the slider on the welcome page and watch the lines near the edges of the chart. To try the full workflow with sample photos:

1. Choose **Start camera calibration**, keep the default checkerboard, and select **Continue to capture**.
2. Select **Load 18 demo photos**, then **Continue to calibration**.
3. Select **Run calibration**, then **Compare before & after**.

The demo calibrates a simulated camera. To correct your own images, repeat the process with photos from your camera.

## How it works

The app knows where the corners on a flat calibration sheet are relative to one another. By finding those corners in photos taken from different angles, it can estimate how your lens bends the image and where the camera was relative to the sheet in each photo. It uses those estimates to correct other images taken with the same setup.

To see how a corner on the sheet becomes a pixel in a photo, expand **How calibration works under the hood** on the welcome page. Pick a corner and adjust the sheet tilt, distance, focal length, or distortion.

## Calibrate your camera

### 1. Prepare a sheet

Choose **Print calibration sheet** to download a PDF. Print at **100% / Actual size**, check the 100 mm ruler, and mount the sheet on a flat surface. You can also download an STL or a two-colour PrusaSlicer 3MF for 3D printing.

If you already have a sheet, enter its dimensions and continue straight to capture. Measure the actual square size for accurate distance estimates.

| Pattern | When to use it | What to enter |
| --- | --- | --- |
| Checkerboard | A good starting point if the whole pattern fits in every photo. | Count **inner corners**. The default 8 × 5 pattern has 9 × 6 squares, each 20 mm wide. |
| ChArUco (AprilTag 36h11) | Useful for close-ups where part of the sheet falls outside the frame. At least six corners must be detected. | Count **squares** and enter the square and marker sizes. For 3D printing, use markers 75% of the square width. |

### 2. Capture different views

Choose **Enable camera** to take pictures or **Add photos** to use existing ones. Aim for **15–20 sharp photos**. Four is the minimum.

- Move the sheet around the frame, especially near the edges and corners where distortion is easiest to see.
- Tilt it in different directions and vary the distance. Avoid glare, blur, and repeated views.
- Keep the same camera, lens, zoom, focus settings, and aspect ratio throughout. Recalibrate if your setup changes.

### 3. Check the calibration

Open **Coverage** to see where the app found corners. If the edges are empty, add photos with the sheet in those areas. Then choose **Run calibration**.

The **RMS error** tells you how closely the predicted corners match the detected ones. Around one pixel or less is a useful starting point. Check any photo with an unusually high error for blur or misplaced corners. You can exclude it and run calibration again.

### 4. Compare and save

Try a fresh photo of a door frame, bookshelf, or tiled wall from the same camera, or switch to **Live camera**. Look for straight lines near the edges. Adjust **Field of view** to keep more of the scene or zoom in to hide black borders.

Download a corrected photo as a PNG, revisit saved calibrations in **Library**, or export the camera matrix and distortion coefficients as JSON. **Use this calibration in your code** provides examples in Python, TypeScript, and C++. If you need the camera’s position relative to a work surface, pin a photo of the sheet on that surface as the **world reference**.

The app calibrates one camera at a time. Stereo calibration and dedicated fisheye models are unsupported.

## Technical details

### Privacy and storage

Camera Calibration runs entirely in your browser. Photos and calibration results stay on your device. There is no account, upload service, or analytics. Clearing site data removes your workspace, saved boards, and calibrations. Export any results you want to keep. Camera access requires HTTPS or localhost.

### Image processing

The app uses a [custom build of OpenCV.js](scripts/opencv/) compiled manually from OpenCV 4.13.0 to WebAssembly with Emscripten. A [Web Worker](src/workers/vision.worker.ts) handles corner detection, calibration, and image correction through Comlink, keeping the interface responsive. Live video reuses correction maps across frames.

The multithreaded build runs when cross-origin isolation and `SharedArrayBuffer` are available. Otherwise the app falls back to the single-threaded build. On static hosts without isolation headers, an optional [service worker](public/sw.js) adds them and reloads the page once.

The exported camera matrix applies to `imageSize`, the working resolution used for calibration (up to 1600 pixels on the long edge). For other resolutions with the same framing and aspect ratio, scale the matrix as shown in the generated examples. The distortion coefficients stay the same.

### Run locally

The interface uses React 19, TypeScript, Tailwind CSS 4, and Rsbuild 2. With Node.js 22.12+ and npm installed, run:

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:3000>. Both OpenCV.js builds are included. To rebuild them after changing the [export list](scripts/opencv/opencv_js.config.py), run `npm run opencv:build` with Docker or Podman installed.

| Command | Purpose |
| --- | --- |
| `npm run build` / `npm run preview` | Build the static site in `dist/` and preview it locally |
| `npm run typecheck` / `npm run lint` | Check types and lint the code |
| `npm test` | Run unit and component tests |
| `npm run test:e2e` | Build and run browser tests with Chromium |

For browser tests, run `npx playwright install chromium` once or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to an installed Chromium executable.

For automation, see the [agent guide](public/llms.txt) and [Camera Calibration skill](public/skills/camera-calibration-lab/SKILL.md).

## License

Licensed under the [Apache License 2.0](LICENSE).
