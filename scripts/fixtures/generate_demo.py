#!/usr/bin/env python3
"""Generate synthetic checkerboard photos with known camera intrinsics.

The output is a deterministic demo/calibration fixture set:
  public/demo/view-XX.jpg       16 distorted 1280x960 views of the board
  public/demo/test-scene.jpg    a distorted straight-line scene for Compare
  public/demo/manifest.json     file list used by the app's Load demo photos button
  tests/fixtures/demo/ground-truth.json
                                K, distortion coefficients and pose metadata

Requires: numpy, opencv-python-headless (cv2). Run from the repo root:
  python scripts/fixtures/generate_demo.py
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
DEMO_DIR = ROOT / "public" / "demo"
GT_DIR = ROOT / "tests" / "fixtures" / "demo"

WIDTH, HEIGHT = 1280, 960
INNER_COLS, INNER_ROWS = 8, 5
SQUARES_COLS, SQUARES_ROWS = INNER_COLS + 1, INNER_ROWS + 1
SQUARE_MM = 20.0
PAD = 1.45

K = np.array([[1000.0, 0.0, 640.0], [0.0, 1000.0, 480.0], [0.0, 0.0, 1.0]], dtype=np.float64)
DIST = np.array([-0.24, 0.07, 0.0012, -0.0008, -0.01], dtype=np.float64)
FX, FY, CX, CY = K[0, 0], K[1, 1], K[0, 2], K[1, 2]

# (target centre u, v), distance Z, pitch, yaw, roll (degrees)
POSES = [
    (640, 480, 520, 6, -5, 2),
    (270, 230, 520, 14, 12, -8),
    (610, 205, 500, -22, 5, 6),
    (1000, 225, 530, 16, -15, 10),
    (250, 475, 470, -8, 24, -12),
    (500, 485, 425, -18, -10, 18),
    (1010, 470, 460, 10, -25, 14),
    (270, 730, 520, -16, 18, -6),
    (640, 755, 480, 24, -6, -10),
    (1000, 715, 530, -14, -18, 8),
    (630, 480, 650, -28, 20, -20),
    (430, 470, 620, 20, -22, 24),
    (860, 480, 390, -10, 12, -16),
    (420, 330, 410, 12, 22, 4),
    (870, 650, 410, -20, -22, -4),
    (640, 500, 450, 5, 5, 32),
    (450, 700, 440, -24, -14, 10),
    (850, 260, 440, 22, 16, -12),
]


def rotation(pitch_deg: float, yaw_deg: float, roll_deg: float) -> np.ndarray:
    p, y, r = np.deg2rad([pitch_deg, yaw_deg, roll_deg])
    rx = np.array([[1, 0, 0], [0, np.cos(p), -np.sin(p)], [0, np.sin(p), np.cos(p)]])
    ry = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    rz = np.array([[np.cos(r), -np.sin(r), 0], [np.sin(r), np.cos(r), 0], [0, 0, 1]])
    return rz @ ry @ rx


def board_texture(ppm: int = 10, margin_mm: float = 55.0) -> tuple[np.ndarray, float]:
    board_w = SQUARES_COLS * SQUARE_MM
    board_h = SQUARES_ROWS * SQUARE_MM
    tw = int(round((board_w + 2 * margin_mm) * ppm))
    th = int(round((board_h + 2 * margin_mm) * ppm))
    texture = np.full((th, tw), 246, dtype=np.uint8)
    for row in range(SQUARES_ROWS):
        for col in range(SQUARES_COLS):
            if (row + col) % 2 == 1:
                x0 = int(round((margin_mm + col * SQUARE_MM) * ppm))
                y0 = int(round((margin_mm + row * SQUARE_MM) * ppm))
                x1 = int(round((margin_mm + (col + 1) * SQUARE_MM) * ppm))
                y1 = int(round((margin_mm + (row + 1) * SQUARE_MM) * ppm))
                texture[y0:y1, x0:x1] = 14
    # Subtle paper shading across the texture.
    shade = np.linspace(0.97, 1.02, tw, dtype=np.float32)[None, :]
    texture = np.clip(texture.astype(np.float32) * shade, 0, 255).astype(np.uint8)
    return texture, margin_mm


def background(rng: np.random.Generator, width: int, height: int) -> np.ndarray:
    y = np.linspace(0, 1, height, dtype=np.float32)[:, None]
    x = np.linspace(0, 1, width, dtype=np.float32)[None, :]
    base = 46 + 26 * y + 12 * x
    noise = rng.normal(0, 2.0, size=(height, width)).astype(np.float32)
    value = np.clip(base + noise, 0, 255).astype(np.uint8)
    return cv2.merge([value, value, value])


def distort_ideal(ideal: np.ndarray, pad_x: float, pad_y: float) -> np.ndarray:
    """Map an ideal pinhole render to a lens-distorted image via dense inverse mapping."""
    us, vs = np.meshgrid(np.arange(WIDTH, dtype=np.float64), np.arange(HEIGHT, dtype=np.float64))
    xd = (us - CX) / FX
    yd = (vs - CY) / FY
    xu, yu = xd.copy(), yd.copy()
    k1, k2, p1, p2, k3 = DIST
    for _ in range(40):
        r2 = xu * xu + yu * yu
        radial = 1 + k1 * r2 + k2 * r2 * r2 + k3 * r2 ** 3
        dx = 2 * p1 * xu * yu + p2 * (r2 + 2 * xu * xu)
        dy = p1 * (r2 + 2 * yu * yu) + 2 * p2 * xu * yu
        xu = (xd - dx) / radial
        yu = (yd - dy) / radial
    map_x = (xu * FX + CX + pad_x).astype(np.float32)
    map_y = (yu * FY + CY + pad_y).astype(np.float32)
    return cv2.remap(ideal, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def render_board_view(texture: np.ndarray, margin_mm: float, pose: tuple[float, float, float, float, float, float]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    target_u, target_v, z, pitch, yaw, roll = pose
    rng = np.random.default_rng(1000 + int(target_u * 7 + target_v * 13 + roll * 3 + z))
    wi, hi = int(round(WIDTH * PAD)), int(round(HEIGHT * PAD))
    pad_x, pad_y = (wi - WIDTH) / 2.0, (hi - HEIGHT) / 2.0
    k_ideal = K.copy()
    k_ideal[0, 2] += pad_x
    k_ideal[1, 2] += pad_y

    board_w = SQUARES_COLS * SQUARE_MM
    board_h = SQUARES_ROWS * SQUARE_MM
    centre = np.array([board_w / 2.0, board_h / 2.0, 0.0])
    rot = rotation(pitch, yaw, roll)
    centre_cam = np.array([z * (target_u - CX) / FX, z * (target_v - CY) / FY, z], dtype=np.float64)
    t_board = centre_cam - rot @ centre

    # Texture corners in board coordinates (origin = top-left inner corner).
    th, tw = texture.shape[:2]
    ppm = 10.0
    corners_obj = np.array([
        [-margin_mm, -margin_mm, 0.0],
        [-margin_mm + tw / ppm, -margin_mm, 0.0],
        [-margin_mm + tw / ppm, -margin_mm + th / ppm, 0.0],
        [-margin_mm, -margin_mm + th / ppm, 0.0],
    ], dtype=np.float64)
    corners_img, _ = cv2.projectPoints(corners_obj, cv2.Rodrigues(rot)[0], t_board, k_ideal, None)
    dst = corners_img.reshape(-1, 2).astype(np.float32)
    src = np.array([[0, 0], [tw, 0], [tw, th], [0, th]], dtype=np.float32)
    H = cv2.getPerspectiveTransform(src, dst)
    ideal = background(rng, wi, hi)
    mask = cv2.warpPerspective(np.full((th, tw), 255, dtype=np.uint8), H, (wi, hi), flags=cv2.INTER_LINEAR)
    warped = cv2.warpPerspective(texture, H, (wi, hi), flags=cv2.INTER_LINEAR, borderValue=246)
    warped = cv2.cvtColor(warped, cv2.COLOR_GRAY2BGR)
    ideal[mask > 127] = warped[mask > 127]
    blurred = cv2.GaussianBlur(ideal, (0, 0), 0.7)
    distorted = distort_ideal(blurred, pad_x, pad_y)
    # Gentle uneven illumination + sensor noise, like a real webcam frame.
    yy, xx = np.mgrid[0:HEIGHT, 0:WIDTH].astype(np.float32)
    vignette = 1.0 - 0.06 * (((xx - CX) / CX) ** 2 + ((yy - CY) / CY) ** 2)
    noisy = np.clip(distorted.astype(np.float32) * vignette[..., None] + rng.normal(0, 1.8, (HEIGHT, WIDTH, 1)), 0, 255).astype(np.uint8)
    rvec = cv2.Rodrigues(rot)[0].reshape(3)
    return noisy, rvec, t_board


def render_test_scene() -> np.ndarray:
    """A straight-line grid scene, then distorted with the same camera model."""
    wi, hi = int(round(WIDTH * PAD)), int(round(HEIGHT * PAD))
    pad_x, pad_y = (wi - WIDTH) / 2.0, (hi - HEIGHT) / 2.0
    rng = np.random.default_rng(77)
    ideal = background(rng, wi, hi)
    # A light wall panel with straight dark lines and coloured blocks.
    x0, y0 = int(pad_x), int(pad_y)
    wall = ideal[y0:y0 + HEIGHT, x0:x0 + WIDTH]
    wall[:] = (120, 132, 138)
    cv2.rectangle(wall, (70, 80), (WIDTH - 70, HEIGHT - 80), (198, 204, 204), 6)
    for x in range(70, WIDTH - 69, 95):
        cv2.line(wall, (x, 80), (x, HEIGHT - 80), (28, 34, 38), 4)
    for y in range(80, HEIGHT - 79, 95):
        cv2.line(wall, (70, y), (WIDTH - 70, y), (28, 34, 38), 4)
    cv2.rectangle(wall, (170, 190), (430, 390), (72, 120, 190), -1)
    cv2.rectangle(wall, (820, 520), (1130, 790), (90, 170, 140), -1)
    cv2.circle(wall, (900, 280), 92, (60, 80, 190), -1)
    cv2.putText(wall, 'STRAIGHT LINES', (225, 780), cv2.FONT_HERSHEY_SIMPLEX, 2.0, (245, 245, 245), 5, cv2.LINE_AA)
    blurred = cv2.GaussianBlur(ideal, (0, 0), 0.6)
    distorted = distort_ideal(blurred, pad_x, pad_y)
    yy, xx = np.mgrid[0:HEIGHT, 0:WIDTH].astype(np.float32)
    vignette = 1.0 - 0.06 * (((xx - CX) / CX) ** 2 + ((yy - CY) / CY) ** 2)
    return np.clip(distorted.astype(np.float32) * vignette[..., None] + rng.normal(0, 1.5, (HEIGHT, WIDTH, 1)), 0, 255).astype(np.uint8)


def main() -> None:
    DEMO_DIR.mkdir(parents=True, exist_ok=True)
    GT_DIR.mkdir(parents=True, exist_ok=True)
    texture, margin_mm = board_texture()
    manifest_images = []
    ground_truth_views = []
    used = 0
    for index, pose in enumerate(POSES, start=1):
        image, rvec, tvec = render_board_view(texture, margin_mm, pose)
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        found, corners = cv2.findChessboardCorners(
            gray, (INNER_COLS, INNER_ROWS),
            cv2.CALIB_CB_ADAPTIVE_THRESH | cv2.CALIB_CB_NORMALIZE_IMAGE,
        )
        if not found:
            print(f"pose {index}: board not detected, skipping")
            continue
        margin = np.min(np.minimum(corners.reshape(-1, 2), np.array([WIDTH, HEIGHT]) - corners.reshape(-1, 2)))
        if margin < 8:
            print(f"pose {index}: corners too close to the frame edge ({margin:.1f}px), skipping")
            continue
        used += 1
        filename = f"view-{used:02d}.jpg"
        cv2.imwrite(str(DEMO_DIR / filename), image, [int(cv2.IMWRITE_JPEG_QUALITY), 93])
        manifest_images.append({"file": filename, "name": f"Demo view {used:02d}"})
        ground_truth_views.append({
            "file": filename,
            "rvec": [float(v) for v in rvec],
            "tvec": [float(v) for v in tvec],
            "minCornerMarginPx": float(margin),
        })
        print(f"pose {index}: {filename} detected, margin {margin:.1f}px")

    test_scene = render_test_scene()
    cv2.imwrite(str(DEMO_DIR / "test-scene.jpg"), test_scene, [int(cv2.IMWRITE_JPEG_QUALITY), 92])

    manifest = {
        "name": "Synthetic wide-angle checkerboard set",
        "description": f"{len(manifest_images)} distorted photos of an 8 × 5 inner-corner board with 20 mm squares, rendered with known intrinsics.",
        "target": {"kind": "checkerboard", "innerCols": INNER_COLS, "innerRows": INNER_ROWS, "squareSizeMm": SQUARE_MM},
        "images": manifest_images,
        "testPhoto": "test-scene.jpg",
    }
    (DEMO_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")

    ground_truth = {
        "source": "scripts/fixtures/generate_demo.py",
        "note": "Synthetic pinhole views rendered with straight squares and then forward-distorted with this OpenCV camera model.",
        "imageSize": {"width": WIDTH, "height": HEIGHT},
        "target": manifest["target"],
        "cameraMatrix": K.tolist(),
        "distortionCoefficients": DIST.tolist(),
        "distortionModel": "standard",
        "views": ground_truth_views,
    }
    (GT_DIR / "ground-truth.json").write_text(json.dumps(ground_truth, indent=2) + "\n")
    print(f"Wrote {used} views, test scene, manifest and ground truth.")


if __name__ == "__main__":
    main()
