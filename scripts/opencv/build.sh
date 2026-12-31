#!/usr/bin/env bash
# Build the OpenCV WebAssembly engine(s).
#
#   bash scripts/opencv/build.sh                 # single + threaded
#   OPENCV_VARIANT=single bash scripts/opencv/build.sh
#   OPENCV_VARIANT=threaded bash scripts/opencv/build.sh
#
# Requires a container runtime (Podman or Docker). Everything else happens in
# the pinned emscripten/emsdk image; nothing is installed on the host.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
OPENCV_VERSION="${OPENCV_VERSION:-4.13.0}"
EMSCRIPTEN_IMAGE="${EMSCRIPTEN_IMAGE:-docker.io/emscripten/emsdk:4.0.7}"
OPENCV_VARIANT="${OPENCV_VARIANT:-all}"
OUT_DIR="${ROOT_DIR}/public/opencv/${OPENCV_VERSION}"

pick_runtime() {
  if [[ -n "${CONTAINER_RUNTIME:-}" ]]; then
    echo "${CONTAINER_RUNTIME}"
  elif docker info >/dev/null 2>&1; then
    echo "docker"
  elif podman info >/dev/null 2>&1; then
    echo "podman"
  else
    echo "error: neither Docker nor Podman is available" >&2
    exit 1
  fi
}

RUNTIME="$(pick_runtime)"

build_variant() {
  local variant="$1"
  local tag="camera-calibration-opencv:${OPENCV_VERSION}-${variant}"
  local container="opencv-artifact-${variant}-$$"

  echo "[opencv] Building ${variant} (OpenCV ${OPENCV_VERSION}, ${EMSCRIPTEN_IMAGE})"
  "${RUNTIME}" build \
    --file "${SCRIPT_DIR}/Dockerfile" \
    --build-arg "OPENCV_VERSION=${OPENCV_VERSION}" \
    --build-arg "EMSCRIPTEN_IMAGE=${EMSCRIPTEN_IMAGE}" \
    --build-arg "VARIANT=${variant}" \
    --target artifact \
    --tag "${tag}" \
    "${SCRIPT_DIR}"

  local tmp_dir
  tmp_dir="$(mktemp -d)"
  "${RUNTIME}" create --name "${container}" "${tag}" >/dev/null
  trap '"${RUNTIME}" rm -f "${container}" >/dev/null 2>&1 || true' RETURN
  "${RUNTIME}" cp "${container}:/artifacts/." "${tmp_dir}/"
  "${RUNTIME}" rm -f "${container}" >/dev/null 2>&1 || true

  rm -rf "${OUT_DIR}/${variant}"
  mkdir -p "${OUT_DIR}/${variant}"
  cp -R "${tmp_dir}/." "${OUT_DIR}/${variant}/"
  rm -rf "${tmp_dir}"

  if [[ ! -f "${OUT_DIR}/${variant}/opencv.js" || ! -f "${OUT_DIR}/${variant}/opencv_js.wasm" ]]; then
    echo "[opencv] Expected opencv.js and opencv_js.wasm in ${OUT_DIR}/${variant}" >&2
    ls -la "${OUT_DIR}/${variant}" >&2 || true
    exit 1
  fi
  echo "[opencv] ${variant} artifacts:"
  ls -lh "${OUT_DIR}/${variant}"
}

case "${OPENCV_VARIANT}" in
  all)
    build_variant single
    build_variant threaded
    ;;
  single|threaded)
    build_variant "${OPENCV_VARIANT}"
    ;;
  *)
    echo "OPENCV_VARIANT must be single, threaded or all" >&2
    exit 1
    ;;
esac

node "${SCRIPT_DIR}/write-manifest.mjs"
