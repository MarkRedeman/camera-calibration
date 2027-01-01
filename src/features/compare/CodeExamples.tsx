import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { Alert, Button, Panel } from '@/components/ui/primitives';
import { SegmentedControl, type SegmentedOption } from '@/components/ui/segmented-control';
import type { CalibrationResult } from '@/features/calibrate/calibration';
import { downloadText } from '@/lib/download';
import { errorMessage } from '@/lib/errors';
import { cn } from '@/lib/cn';
import { copyText } from '@/lib/images';
import { highlightSnippet } from '@/lib/calibration/highlight';
import {
  calibrationSnippet,
  hasPinnedReference,
  snippetFileName,
  snippetMimeType,
  type SnippetLanguage,
  type SnippetTask,
} from '@/lib/calibration/snippets';

const TASK_OPTIONS: readonly SegmentedOption<SnippetTask>[] = [
  { id: 'undistort', label: 'Undistort an image' },
  { id: 'pose', label: 'Pinned camera pose' },
];

const LANGUAGE_OPTIONS: readonly SegmentedOption<SnippetLanguage>[] = [
  { id: 'python', label: 'Python · OpenCV' },
  { id: 'typescript', label: 'TypeScript · OpenCV.js' },
  { id: 'cpp', label: 'C++ · OpenCV' },
];

const LANGUAGE_NAMES: Record<SnippetLanguage, string> = {
  python: 'Python',
  typescript: 'TypeScript',
  cpp: 'C++',
};

const TASK_NAMES: Record<SnippetTask, string> = {
  undistort: 'undistortion',
  pose: 'pinned pose',
};

interface CopyState {
  key: string;
  status: 'copied' | 'failed';
}

export function CodeExamples({ calibration, alpha }: { calibration: CalibrationResult; alpha: number }) {
  const [task, setTask] = useState<SnippetTask>('undistort');
  const [language, setLanguage] = useState<SnippetLanguage>('python');
  const [copyState, setCopyState] = useState<CopyState | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const pinned = hasPinnedReference(calibration);
  // Never ask the generator for a pose snippet when no reference view is pinned.
  const effectiveTask: SnippetTask = task === 'pose' && !pinned ? 'undistort' : task;
  const referenceIndex = pinned
    ? calibration.views.findIndex((view) => view.imageId === calibration.referenceViewId) + 1
    : 0;

  let code = '';
  let generationError: string | null = null;
  try {
    code = calibrationSnippet({ result: calibration, alpha, language, task: effectiveTask });
  } catch (error) {
    generationError = errorMessage(error, 'Could not generate a code example for this calibration.');
  }

  const highlightedCode = useMemo(
    () => (generationError ? '' : highlightSnippet(code, language)),
    [code, generationError, language],
  );
  const fileName = snippetFileName(calibration.name, language, effectiveTask);
  const stateKey = `${calibration.id}|${calibration.name}|${language}|${effectiveTask}|${alpha}`;
  const status = copyState?.key === stateKey ? copyState.status : 'idle';
  const codeLabel = `${LANGUAGE_NAMES[language]} ${TASK_NAMES[effectiveTask]} code example`;

  const handleCopy = async () => {
    const ok = await copyText(code);
    if (!mountedRef.current) return;
    setCopyState({ key: stateKey, status: ok ? 'copied' : 'failed' });
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(
      () => {
        if (!mountedRef.current) return;
        setCopyState((current) => (current?.key === stateKey ? null : current));
      },
      ok ? 2500 : 6000,
    );
  };

  const handleDownload = () => {
    downloadText(code, fileName, snippetMimeType(language));
  };

  return (
    <Panel className="min-w-0 space-y-4">
      <div>
        <h3 className="text-lg font-semibold tracking-[-0.02em]">Use this calibration in your code</h3>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-ink-mute">
          Generated from this calibration and the Compare field of view. Paste it into your project and point it at a
          photo — use the same camera, zoom, focus and aspect ratio as the calibration photos. The snippets return the
          full undistorted frame, without the optional crop below.
        </p>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-x-6">
          <div>
            <p className="mb-1.5 text-xs font-medium text-ink-mid">Task</p>
            <SegmentedControl<SnippetTask>
              ariaLabel="Code example task"
              value={effectiveTask}
              onChange={setTask}
              options={TASK_OPTIONS.map((option) => ({
                ...option,
                disabled: option.id === 'pose' && !pinned,
              }))}
            />
            <p className="mt-1.5 text-xs leading-5 text-ink-faint">
              {pinned
                ? referenceIndex > 0
                  ? `Uses View ${String(referenceIndex).padStart(2, '0')} as the world frame.`
                  : undefined
                : 'Pin a view in Calibrate to unlock the pinned pose example.'}
            </p>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-ink-mid">Language</p>
            <SegmentedControl<SnippetLanguage>
              ariaLabel="Code example language"
              role="tablist"
              value={language}
              onChange={setLanguage}
              options={LANGUAGE_OPTIONS}
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            aria-label="Copy code example"
            icon={status === 'copied' ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            disabled={generationError !== null}
            onClick={() => void handleCopy()}
          >
            {status === 'copied' ? 'Copied' : 'Copy'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Download code example"
            icon={<Download className="size-3.5" aria-hidden />}
            disabled={generationError !== null}
            onClick={handleDownload}
          >
            Download
          </Button>
        </div>
      </div>

      {generationError && (
        <Alert tone="warning" title="Could not generate the code example">
          {generationError}
        </Alert>
      )}

      <div className="preview-well overflow-x-auto rounded-xl border border-line/70">
        <pre
          // rslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          aria-label={codeLabel}
          className="w-max min-w-full whitespace-pre p-4 font-mono text-xs leading-5 text-ink-soft"
        >
          <code className="code-highlight" dangerouslySetInnerHTML={{ __html: highlightedCode }} />
        </pre>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          role="status"
          aria-live="polite"
          className={cn('min-h-4 text-xs leading-5', status === 'failed' ? 'text-danger' : 'text-accent')}
        >
          {status === 'copied'
            ? 'Code copied to clipboard.'
            : status === 'failed'
              ? 'Copy failed — select the code instead.'
              : ''}
        </span>
        <span className="font-mono text-xs text-ink-faint">{fileName}</span>
      </div>
    </Panel>
  );
}
