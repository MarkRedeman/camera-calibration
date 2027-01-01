import { Component, Fragment, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button, Panel } from '@/components/ui/primitives';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
  retryKey: number;
}

/**
 * Catches unexpected render errors in a page/subtree and offers a remount
 * retry without discarding the workspace stored in IndexedDB.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, retryKey: 0 };

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unexpected UI error', error, info.componentStack);
  }

  retry = () => {
    this.setState((state) => ({ error: null, retryKey: state.retryKey + 1 }));
  };

  render() {
    const { error, retryKey } = this.state;
    if (!error) {
      return <Fragment key={retryKey}>{this.props.children}</Fragment>;
    }

    return (
      <Panel className="mx-auto max-w-xl space-y-4 text-center" role="alert">
        <span className="mx-auto grid size-11 place-items-center rounded-xl border border-warn/30 bg-warn/10 text-warn">
          <AlertTriangle className="size-5" aria-hidden />
        </span>
        <div>
          <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">Something went wrong</h2>
          <p className="mt-1.5 text-sm leading-6 text-ink-mute">
            This view hit an unexpected error. Your photos and saved calibrations are still stored on this device.
          </p>
          {error.message && (
            <p className="mt-3 rounded-lg border border-line/60 bg-paper/40 px-3 py-2 font-mono text-xs leading-5 text-ink-mute">
              {error.message}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button variant="primary" icon={<RotateCcw className="size-4" aria-hidden />} onClick={this.retry}>
            Try again
          </Button>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Reload app
          </Button>
        </div>
      </Panel>
    );
  }
}
