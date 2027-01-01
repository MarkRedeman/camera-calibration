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


objdetect = {
    '': [
        'getPredefinedDictionary',
    ],
    'aruco_PredefinedDictionaryType': [],
    'aruco_Dictionary': [
        'Dictionary',
        'getDistanceToId',
        'generateImageMarker',
        'getByteListFromBits',
        'getBitsFromByteList',
    ],
    'aruco_Board': [
        'Board',
        'matchImagePoints',
        'generateImage',
    ],
    'aruco_CharucoParameters': [
        'CharucoParameters',
    ],
    'aruco_CharucoBoard': [
        'CharucoBoard',
        'generateImage',
        'getChessboardCorners',
        'getNearestMarkerCorners',
        'checkCharucoCornersCollinear',
        'matchImagePoints',
        'getLegacyPattern',
        'setLegacyPattern',
    ],
    'aruco_DetectorParameters': [
        'DetectorParameters',
    ],
    'aruco_RefineParameters': [
        'RefineParameters',
    ],
    'aruco_CharucoDetector': [
        'CharucoDetector',
        'setBoard',
        'setCharucoParameters',
        'setDetectorParameters',
        'setRefineParameters',
        'detectBoard',
    ],
}

white_list = makeWhiteList([core, imgproc, calib3d, objdetect])  # noqa: F821
