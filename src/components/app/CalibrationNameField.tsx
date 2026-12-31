import { useEffect, useState } from 'react';
import { TextField } from '@/components/ui/forms';

/**
 * Text input that keeps a local draft and commits on blur / Enter, so clearing
 * the field while typing does not immediately rename the calibration to a
 * placeholder.
 */
export function CalibrationNameField({
  value,
  onCommit,
  className,
}: {
  value: string;
  onCommit: (name: string) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = () => {
    const next = draft.trim();
    if (next && next !== value) onCommit(next);
    else if (!next) setDraft(value);
  };

  return (
    <TextField
      aria-label="Calibration name"
      value={draft}
      onValueChange={setDraft}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        } else if (event.key === 'Escape') {
          setDraft(value);
          event.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
}
