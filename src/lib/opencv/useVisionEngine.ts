import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { getVisionClient, type VisionClient, type VisionState } from './client';

export interface UseVisionEngineResult {
  client: VisionClient;
  state: VisionState;
  retry: () => void;
}

const serverSnapshot: VisionState = { status: 'idle' };

/** Subscribe to the shared vision worker and start loading the engine once. */
export function useVisionEngine(): UseVisionEngineResult {
  const client = getVisionClient();
  const state = useSyncExternalStore(client.subscribe, client.getState, () => serverSnapshot);

  useEffect(() => {
    void client.init().catch(() => {
      // The client exposes the error through state; callers render it.
    });
  }, [client]);

  const retry = useCallback(() => {
    client.dispose();
    void client.init().catch(() => {});
  }, [client]);

  return { client, state, retry };
}
