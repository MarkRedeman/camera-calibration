export type CameraErrorCode =
  | 'unsupported'
  | 'insecure'
  | 'denied'
  | 'not-found'
  | 'busy'
  | 'overconstrained'
  | 'unknown';

export class CameraError extends Error {
  readonly code: CameraErrorCode;
  readonly hint: string;

  constructor(code: CameraErrorCode, message: string, hint: string) {
    super(message);
    this.name = 'CameraError';
    this.code = code;
    this.hint = hint;
  }
}

export function toCameraError(error: unknown): CameraError {
  if (error instanceof CameraError) return error;
  const name = error instanceof DOMException ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return new CameraError(
        'denied',
        'Camera permission was denied.',
        'Allow camera access in your browser’s site settings, or add photos from disk instead.',
      );
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return new CameraError(
        'not-found',
        'No camera was found.',
        'Connect a camera and try again, or add photos from disk.',
      );
    case 'NotReadableError':
    case 'TrackStartError':
      return new CameraError(
        'busy',
        'The camera is already in use.',
        'Close other apps or tabs using this camera, then try again. On phones, only one tab can use a camera at a time.',
      );
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return new CameraError(
        'overconstrained',
        'This camera does not offer a compatible video mode.',
        'Pick another camera or try again — the browser will negotiate a supported resolution.',
      );
    default:
      return new CameraError(
        'unknown',
        'The camera could not be started.',
        'Check the camera connection and browser permissions, or add photos from disk.',
      );
  }
}

export function cameraSupportError(): CameraError | null {
  if (typeof window === 'undefined') return null;
  if (!window.isSecureContext) {
    return new CameraError(
      'insecure',
      'Camera access needs a secure page.',
      'Open the app over HTTPS or on localhost. You can still add photos from disk.',
    );
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return new CameraError(
      'unsupported',
      'This browser does not support camera capture.',
      'Use a recent version of Chrome, Edge, Firefox or Safari, or add photos from disk.',
    );
  }
  return null;
}
