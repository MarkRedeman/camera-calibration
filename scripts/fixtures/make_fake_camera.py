#!/usr/bin/env python3
"""Build a small looping Y4M video for Chromium's fake camera tests.

The clip shows the synthetic checkerboard from public/demo/view-16.jpg at
640x480 (4:3, matching the demo calibration aspect ratio), repeated so the
browser has a stable stream while Playwright drives the UI.
"""
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "public" / "demo" / "view-16.jpg"
OUTPUT = ROOT / "tests" / "fixtures" / "fake-camera-checkerboard.y4m"
WIDTH, HEIGHT, FRAMES = 640, 480, 3


def main() -> None:
    image = cv2.imread(str(SOURCE))
    image = cv2.resize(image, (WIDTH, HEIGHT), interpolation=cv2.INTER_AREA)
    i420 = cv2.cvtColor(image, cv2.COLOR_BGR2YUV_I420)
    header = f"YUV4MPEG2 W{WIDTH} H{HEIGHT} F30:1 Ip A0:0 C420jpeg\n".encode()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("wb") as stream:
        stream.write(header)
        for _ in range(FRAMES):
            stream.write(b"FRAME\n")
            stream.write(i420.tobytes())
    print(f"Wrote {OUTPUT} ({OUTPUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
