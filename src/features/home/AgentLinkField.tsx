import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import { copyText } from '@/lib/images';

/**
 * Resolve a published static asset next to the app, so root and subpath
 * deployments both link to the files they actually serve.
 */
export function publishedAssetUrl(path: string, href: string = window.location.href): string {
  return new URL(path, new URL('.', href)).href;
}

/** Compact pointer to the published llms.txt entry point for AI agents. */
export function AgentLinkField() {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const url = publishedAssetUrl('llms.txt');

  const handleCopy = async () => {
    const ok = await copyText(url);
    setStatus(ok ? 'copied' : 'failed');
  };

  return (
    <div className="mt-4 flex max-w-[29rem] flex-wrap items-center gap-2">
      <div className="preview-well flex min-w-0 flex-1 items-center rounded-lg border border-line/50 px-2.5 py-1.5">
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          aria-label="Open llms.txt"
          className="num min-w-0 flex-1 truncate font-mono text-xs text-ink-soft transition-colors hover:text-accent"
        >
          {url}
        </a>
      </div>
      <Button
        variant="secondary"
        size="sm"
        aria-label="Copy llms.txt URL"
        icon={
          status === 'copied' ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />
        }
        onClick={() => void handleCopy()}
      >
        {status === 'copied' ? 'Copied' : 'Copy'}
      </Button>
      <span
        role="status"
        aria-live="polite"
        className={status === 'failed' ? 'basis-full text-xs leading-5 text-danger' : 'sr-only'}
      >
        {status === 'copied'
          ? 'URL copied to clipboard.'
          : status === 'failed'
            ? 'Copy failed — select the URL instead.'
            : ''}
      </span>
    </div>
  );
}
