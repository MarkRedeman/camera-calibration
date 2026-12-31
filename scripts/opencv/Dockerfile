ARG EMSCRIPTEN_IMAGE=docker.io/emscripten/emsdk:4.0.7
FROM ${EMSCRIPTEN_IMAGE} AS builder

ARG OPENCV_VERSION=4.13.0
ARG VARIANT=single
ENV OPENCV_VERSION=${OPENCV_VERSION}
ENV VARIANT=${VARIANT}
WORKDIR /work

# OpenCV at the pinned release.
RUN git clone --depth 1 --branch "${OPENCV_VERSION}" https://github.com/opencv/opencv.git /work/opencv

# Our whitelist replaces the stock one.
COPY opencv_js.config.py /work/opencv/platforms/js/opencv_js.config.py

# OpenCV 4.12+ passes -s DEMANGLE_SUPPORT=1, which modern Emscripten removed.
RUN sed -i 's/ -s DEMANGLE_SUPPORT=1//' /work/opencv/modules/js/CMakeLists.txt

# Build the WebAssembly + JavaScript bindings. The threaded variant uses
# Emscripten pthreads; runtime selection falls back to the single build when
# the page is not cross-origin isolated.
RUN set -eux; \
    EXTRA=""; \
    if [ "${VARIANT}" = "threaded" ]; then EXTRA="--threads"; fi; \
    python3 /work/opencv/platforms/js/build_js.py /work/build \
      --build_wasm \
      --disable_single_file \
      --config /work/opencv/platforms/js/opencv_js.config.py \
      --emscripten_dir /emsdk/upstream/emscripten \
      --build_flags="-s ENVIRONMENT=web,worker" \
      ${EXTRA} \
      2>&1 | tee /work/build.log

# Collect the runtime files at the root of /artifacts. OpenCV's JS output loads
# its .wasm (and any pthread helper) relative to the JS file, so keep the
# directory layout exactly as produced.
RUN mkdir -p /artifacts && \
    find /work/build/bin -maxdepth 1 -type f \( -name 'opencv*.js' -o -name 'opencv*.wasm' -o -name '*.worker.js' \) -exec cp {} /artifacts/ \; && \
    ls -la /artifacts

FROM scratch AS artifact
COPY --from=builder /artifacts/ /artifacts/
