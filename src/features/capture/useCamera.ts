import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { CameraController, type CameraSnapshot } from '@/lib/camera/CameraController';

const initialSnapshot: CameraSnapshot = {
  status: 'idle',
  devices: [],
  activeDeviceId: null,
  error: null,
};

export interface UseCameraResult {
  controller: CameraController;
  snapshot: CameraSnapshot;
  connect: () => void;
  switchTo: (deviceId: string) => void;
}

/**
 * Owns a CameraController for the lifetime of the Capture step and connects
 * as soon as the step opens. The browser shows its permission prompt on the
 * first visit; after that the last camera reconnects automatically.
 */
export function useCamera(): UseCameraResult {
  const [controller] = useState(() => new CameraController());
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, () => initialSnapshot);

  useEffect(() => {
    void controller.connect();
    return () => controller.stop();
  }, [controller]);

  const connect = useCallback(() => {
    void controller.connect();
  }, [controller]);

  const switchTo = useCallback(
    (deviceId: string) => {
      void controller.switchTo(deviceId);
    },
    [controller],
  );

  return { controller, snapshot, connect, switchTo };
}
