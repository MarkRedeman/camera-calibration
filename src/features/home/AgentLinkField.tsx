import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyText } from '@/lib/images';

/**
 * Resolve a published static asset next to the app, so root and subpath
 * deployments both link to the files they actually serve.
 */
export function publishedAssetUrl(path: string, href: string = window.location.href): string {
  return new URL(path, new URL('.', href)).href;
}

/** Compact, copyable prompt pointing an AI agent at the published skill. */
export function AgentLinkField() {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const skillUrl = publishedAssetUrl('skills/camera-calibration-lab/SKILL.md');
  const prompt = `Read the Camera Calibration Lab skill at ${skillUrl} and use it to help me calibrate my camera.`;

  const handleCopy = async () => {
    const ok = await copyText(prompt);
    setStatus(ok ? 'copied' : 'failed');
  };

  return (
    <div className="mt-4 flex max-w-[29rem] flex-wrap items-center gap-2">
      <span className="shrink-0 text-xs text-ink-faint">For AI agents</span>
      <div className="preview-well flex min-w-0 flex-1 items-stretch overflow-hidden rounded-lg border border-line/50">
        <a
          href={skillUrl}
          target="_blank"
          rel="noreferrer"
          title={prompt}
          className="num flex min-w-0 flex-1 items-center px-2.5 py-2 font-mono text-xs text-ink-soft transition-colors hover:text-accent"
        >
          <span className="truncate">{prompt}</span>
        </a>
        <button
          type="button"
          aria-label="Copy agent prompt"
          onClick={() => void handleCopy()}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 border-l border-line/50 bg-surface px-2.5 text-[0.8rem] font-sans font-semibold leading-none tracking-[-0.01em] text-ink transition-colors hover:bg-paper-deep active:translate-y-px"
        >
          {status === 'copied' ? (
            <Check className="size-3.5" aria-hidden />
          ) : (
            <Copy className="size-3.5" aria-hidden />
          )}
          {status === 'copied' ? 'Copied' : 'Copy'}
        </button>
      </div>
      <span
        role="status"
        aria-live="polite"
        className={status === 'failed' ? 'basis-full text-xs leading-5 text-danger' : 'sr-only'}
      >
        {status === 'copied'
          ? 'Prompt copied to clipboard.'
          : status === 'failed'
            ? 'Copy failed — select the prompt instead.'
            : ''}
      </span>
    </div>
  );
}
