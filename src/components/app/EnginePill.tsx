import { Cpu, RotateCcw } from 'lucide-react';
import type { UseVisionEngineResult } from '@/lib/opencv/useVisionEngine';
import { cn } from '@/lib/cn';
import { Spinner } from '@/components/ui/primitives';

export function engineVariantLabel(variant: 'single' | 'threaded'): string {
  return variant === 'threaded' ? 'multi-thread' : 'single-thread';
}

export function EnginePill({ engine, compact = false }: { engine: UseVisionEngineResult; compact?: boolean }) {
  const { state, retry } = engine;
  if (state.status === 'ready' && state.info) {
    return (
      <span
        className={cn(
          'inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-3 text-[0.72rem] font-medium text-mist-300',
          compact && 'h-7 px-2.5 text-[0.68rem]',
        )}
        title={`OpenCV ${state.info.opencvVersion} compiled to WebAssembly (${engineVariantLabel(state.info.variant)})`}
      >
        <Cpu className="size-3.5 text-signal-400" aria-hidden />
        <span className="hidden sm:inline">
          OpenCV {state.info.opencvVersion} · {engineVariantLabel(state.info.variant)}
        </span>
        <span className="sm:hidden">WASM ready</span>
      </span>
    );
  }
  if (state.status === 'error') {
    return (
      <button
        type="button"
        onClick={retry}
        className="inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-full border border-danger-400/30 bg-danger-950/60 px-3 text-[0.72rem] font-medium text-danger-400 transition-colors hover:bg-danger-950/90"
        title={state.error ?? 'OpenCV failed to load'}
      >
        <RotateCcw className="size-3.5" aria-hidden />
        Engine failed · retry
      </button>
    );
  }
  return (
    <span className="inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-3 text-[0.72rem] font-medium text-mist-400">
      {state.status === 'loading' ? <Spinner className="size-3.5" /> : <Cpu className="size-3.5" aria-hidden />}
      <span className="hidden sm:inline">{state.status === 'loading' ? 'Starting OpenCV…' : 'OpenCV idle'}</span>
    </span>
  );
}
