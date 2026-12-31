# OpenCV.js whitelist for Camera Calibration Lab.
# Only APIs actually used by src/lib/opencv are exported, keeping the build
# small. `npm run opencv:build` compiles this with OpenCV 4.13.0.

core = {
    '': [
        'absdiff',
        'add',
        'subtract',
        'multiply',
        'divide',
        'meanStdDev',
        'split',
        'merge',
        'norm',
    ],
    'Algorithm': [],
}

imgproc = {
    '': [
        'cvtColor',
        'resize',
        'Laplacian',
        'cornerSubPix',
        'GaussianBlur',
        'remap',
    ],
}

calib3d = {
    '': [
        'findChessboardCorners',
        'calibrateCameraExtended',
        'projectPoints',
        'undistort',
        'getOptimalNewCameraMatrix',
        'getDefaultNewCameraMatrix',
        'initUndistortRectifyMap',
        'Rodrigues',
    ],
}

white_list = makeWhiteList([core, imgproc, calib3d])  # noqa: F821
