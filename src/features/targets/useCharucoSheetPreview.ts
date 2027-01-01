import { useEffect, useState } from 'react';
import type { CharucoPattern } from '@/features/engine';
import type { UseVisionEngineResult } from '@/lib/opencv/useVisionEngine';
import { isCharuco, type CharucoSpec, type TargetSpec } from './target';
import { errorMessage } from '@/lib/errors';

export interface RenderedPreview {
  spec: CharucoSpec;
  url: string;
  pattern: CharucoPattern;
  width: number;
  height: number;
}

export function useCharucoSheetPreview(spec: TargetSpec, engine: UseVisionEngineResult) {
  const [preview, setPreview] = useState<RenderedPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    setPreview(null);
    setPreviewError(null);
    if (!isCharuco(spec) || engine.state.status !== 'ready') return;
    let cancelled = false;
    let url: string | undefined;
    void engine.client.renderCharucoSheet({ target: spec, pixelsPerSquare: 128 })
      .then((rendered) => {
        if (cancelled) return;
        url = URL.createObjectURL(rendered.blob);
        setPreview({ spec, url, pattern: rendered.pattern, width: rendered.width, height: rendered.height });
      })
      .catch((error: unknown) => {
        if (!cancelled) setPreviewError(errorMessage(error, 'The ChArUco sheet could not be rendered.'));
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [engine.client, engine.state.status, spec]);

  return { activePreview: preview?.spec === spec ? preview : null, previewError };
}
