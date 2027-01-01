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
          'inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-[4px] border border-signal-400/35 bg-signal-950/45 px-3 font-mono text-[0.68rem] font-medium tracking-[0.02em] text-signal-300',
          compact && 'h-7 px-2.5 text-[0.64rem]',
        )}
        title={`OpenCV ${state.info.opencvVersion} compiled to WebAssembly (${engineVariantLabel(state.info.variant)})`}
      >
        <Cpu className="size-3.5 text-signal-400" aria-hidden />
        <span className="hidden sm:inline">
          OpenCV {state.info.opencvVersion} · {engineVariantLabel(state.info.variant)}
        </span>
        <span className="sm:hidden">WASM</span>
      </span>
    );
  }
  if (state.status === 'error') {
    return (
      <button
        type="button"
        onClick={retry}
        className="inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-[4px] border border-danger-400/40 bg-danger-950/60 px-3 font-mono text-[0.68rem] font-medium tracking-[0.02em] text-danger-400 transition-colors hover:bg-danger-950/90"
        title={state.error ?? 'OpenCV failed to load'}
      >
        <RotateCcw className="size-3.5" aria-hidden />
        Engine failed · retry
      </button>
    );
  }
  return (
    <span className="inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-[4px] border border-signal-300/25 bg-ink-950/35 px-3 font-mono text-[0.68rem] font-medium tracking-[0.02em] text-mist-400">
      {state.status === 'loading' ? <Spinner className="size-3.5" /> : <Cpu className="size-3.5" aria-hidden />}
      <span className="hidden sm:inline">{state.status === 'loading' ? 'Starting OpenCV…' : 'OpenCV idle'}</span>
    </span>
  );
}
