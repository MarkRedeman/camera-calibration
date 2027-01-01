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
 * Ask for access only after the user chooses the camera. Reconnect a previously
 * authorised camera when the browser supports permission queries.
 */
export function useCamera(): UseCameraResult {
  const [controller] = useState(() => new CameraController());
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, () => initialSnapshot);

  useEffect(() => {
    let active = true;
    void navigator.permissions?.query({ name: 'camera' }).then(({ state }) => {
      if (active && state === 'granted' && controller.getSnapshot().status === 'idle') void controller.connect();
    }).catch(() => { /* Manual connection remains available. */ });
    return () => {
      active = false;
      controller.stop();
    };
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
