#!/usr/bin/env python3
"""Generate synthetic ChArUco (AprilTag 36h11) photos with known intrinsics.

Outputs:
  public/demo-charuco/view-XX.jpg
  public/demo-charuco/manifest.json
  tests/fixtures/demo-charuco/ground-truth.json

Requires numpy + opencv-python-headless with aruco support.
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
DEMO_DIR = ROOT / "public" / "demo-charuco"
GT_DIR = ROOT / "tests" / "fixtures" / "demo-charuco"

WIDTH, HEIGHT = 1280, 960
SQUARES_X, SQUARES_Y = 6, 4
SQUARE_MM, MARKER_MM = 30.0, 22.5
PAD = 1.45

K = np.array([[1000.0, 0.0, 640.0], [0.0, 1000.0, 480.0], [0.0, 0.0, 1.0]], dtype=np.float64)
DIST = np.array([-0.24, 0.07, 0.0012, -0.0008, -0.01], dtype=np.float64)
FX, FY, CX, CY = K[0, 0], K[1, 1], K[0, 2], K[1, 2]

# Targets are the board centres in final distorted pixels: (u, v, Z mm, pitch, yaw, roll).
POSES = [
    (640, 480, 500, 6, -5, 2),
    (300, 250, 500, 14, 12, -8),
    (640, 220, 480, -20, 5, 6),
    (980, 250, 510, 16, -14, 10),
    (280, 480, 470, -8, 22, -12),
    (500, 500, 430, -16, -10, 18),
    (1000, 480, 470, 10, -22, 14),
    (300, 720, 500, -14, 16, -6),
    (640, 740, 480, 22, -6, -10),
    (980, 710, 510, -14, -16, 8),
    (620, 480, 590, -24, 18, -18),
    (430, 470, 570, 18, -20, 22),
    (860, 480, 420, -10, 12, -16),
    (430, 350, 430, 12, 20, 4),
    (850, 640, 430, -18, -20, -4),
    (640, 490, 440, 5, 5, 30),
]


def rotation(pitch_deg: float, yaw_deg: float, roll_deg: float) -> np.ndarray:
    p, y, r = np.deg2rad([pitch_deg, yaw_deg, roll_deg])
    rx = np.array([[1, 0, 0], [0, np.cos(p), -np.sin(p)], [0, np.sin(p), np.cos(p)]])
    ry = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    rz = np.array([[np.cos(r), -np.sin(r), 0], [np.sin(r), np.cos(r), 0], [0, 0, 1]])
    return rz @ ry @ rx


def make_texture() -> tuple[np.ndarray, float]:
    dictionary = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_APRILTAG_36h11)
    board = cv2.aruco.CharucoBoard((SQUARES_X, SQUARES_Y), SQUARE_MM, MARKER_MM, dictionary)
    ppm = 10
    board_px = (int(SQUARES_X * SQUARE_MM * ppm), int(SQUARES_Y * SQUARE_MM * ppm))
    pattern = board.generateImage(board_px, marginSize=0, borderBits=1)
    margin_mm = 50.0
    margin_px = int(margin_mm * ppm)
    texture = cv2.copyMakeBorder(pattern, margin_px, margin_px, margin_px, margin_px, cv2.BORDER_CONSTANT, value=246)
    return texture, margin_mm


def background(rng: np.random.Generator, width: int, height: int) -> np.ndarray:
    y = np.linspace(0, 1, height, dtype=np.float32)[:, None]
    x = np.linspace(0, 1, width, dtype=np.float32)[None, :]
    base = 46 + 26 * y + 12 * x
    noise = rng.normal(0, 2.0, size=(height, width)).astype(np.float32)
    value = np.clip(base + noise, 0, 255).astype(np.uint8)
    return cv2.merge([value, value, value])


def distort_ideal(ideal: np.ndarray, pad_x: float, pad_y: float) -> np.ndarray:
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


def render_view(texture: np.ndarray, margin_mm: float, pose: tuple[float, float, float, float, float, float]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    target_u, target_v, z, pitch, yaw, roll = pose
    rng = np.random.default_rng(5000 + int(target_u * 3 + target_v * 7 + z + roll))
    wi, hi = int(round(WIDTH * PAD)), int(round(HEIGHT * PAD))
    pad_x, pad_y = (wi - WIDTH) / 2.0, (hi - HEIGHT) / 2.0
    k_ideal = K.copy()
    k_ideal[0, 2] += pad_x
    k_ideal[1, 2] += pad_y

    board_w = SQUARES_X * SQUARE_MM
    board_h = SQUARES_Y * SQUARE_MM
    rot = rotation(pitch, yaw, roll)
    centre = np.array([board_w / 2.0, board_h / 2.0, 0.0])
    centre_cam = np.array([z * (target_u - CX) / FX, z * (target_v - CY) / FY, z], dtype=np.float64)
    t_board = centre_cam - rot @ centre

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
    texture_bgr = cv2.cvtColor(texture, cv2.COLOR_GRAY2BGR)
    warped = cv2.warpPerspective(texture_bgr, H, (wi, hi), flags=cv2.INTER_LINEAR, borderValue=246)
    mask = cv2.warpPerspective(np.full((th, tw), 255, dtype=np.uint8), H, (wi, hi), flags=cv2.INTER_LINEAR)
    ideal = background(rng, wi, hi)
    ideal[mask > 127] = warped[mask > 127]
    blurred = cv2.GaussianBlur(ideal, (0, 0), 0.7)
    distorted = distort_ideal(blurred, pad_x, pad_y)
    yy, xx = np.mgrid[0:HEIGHT, 0:WIDTH].astype(np.float32)
    vignette = 1.0 - 0.06 * (((xx - CX) / CX) ** 2 + ((yy - CY) / CY) ** 2)
    noisy = np.clip(distorted.astype(np.float32) * vignette[..., None] + rng.normal(0, 1.8, (HEIGHT, WIDTH, 1)), 0, 255).astype(np.uint8)
    rvec = cv2.Rodrigues(rot)[0].reshape(3)
    return noisy, rvec, t_board


def main() -> None:
    DEMO_DIR.mkdir(parents=True, exist_ok=True)
    GT_DIR.mkdir(parents=True, exist_ok=True)
    texture, margin_mm = make_texture()
    dictionary = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_APRILTAG_36h11)
    board = cv2.aruco.CharucoBoard((SQUARES_X, SQUARES_Y), SQUARE_MM, MARKER_MM, dictionary)
    detector = cv2.aruco.CharucoDetector(board)

    manifest_images = []
    gt_views = []
    used = 0
    for index, pose in enumerate(POSES, start=1):
        image, rvec, tvec = render_view(texture, margin_mm, pose)
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        charuco_corners, charuco_ids, marker_corners, marker_ids = detector.detectBoard(gray)
        if charuco_corners is None or charuco_ids is None or len(charuco_ids) < 8:
            print(f"pose {index}: not enough corners, skipping")
            continue
        used += 1
        filename = f"view-{used:02d}.jpg"
        cv2.imwrite(str(DEMO_DIR / filename), image, [int(cv2.IMWRITE_JPEG_QUALITY), 93])
        manifest_images.append({"file": filename, "name": f"ChArUco view {used:02d}"})
        gt_views.append({
            "file": filename,
            "rvec": [float(v) for v in rvec],
            "tvec": [float(v) for v in tvec],
            "charucoCorners": int(len(charuco_ids)),
            "markers": int(0 if marker_ids is None else len(marker_ids)),
        })
        print(f"pose {index}: {filename} corners={len(charuco_ids)} markers={0 if marker_ids is None else len(marker_ids)}")

    target = {
        "kind": "charuco",
        "squaresX": SQUARES_X,
        "squaresY": SQUARES_Y,
        "squareSizeMm": SQUARE_MM,
        "markerSizeMm": MARKER_MM,
        "dictionary": "APRILTAG_36H11",
        "legacyPattern": False,
    }
    manifest = {
        "name": "Synthetic wide-angle ChArUco set (AprilTag 36h11)",
        "description": f"{len(manifest_images)} distorted photos of a {SQUARES_X} × {SQUARES_Y} ChArUco board with {SQUARE_MM:g} mm squares and {MARKER_MM:g} mm AprilTag 36h11 markers.",
        "target": target,
        "images": manifest_images,
    }
    (DEMO_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    ground_truth = {
        "source": "scripts/fixtures/generate_charuco_demo.py",
        "note": "Synthetic ChArUco views rendered with straight geometry and forward-distorted with this OpenCV camera model.",
        "imageSize": {"width": WIDTH, "height": HEIGHT},
        "target": target,
        "cameraMatrix": K.tolist(),
        "distortionCoefficients": DIST.tolist(),
        "distortionModel": "standard",
        "views": gt_views,
    }
    (GT_DIR / "ground-truth.json").write_text(json.dumps(ground_truth, indent=2) + "\n")
    print(f"Wrote {used} ChArUco views + manifests.")


if __name__ == "__main__":
    main()
