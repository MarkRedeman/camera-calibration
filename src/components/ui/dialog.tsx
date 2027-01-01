import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { tv } from 'tailwind-variants';
import { Button } from './primitives';

const dialogSurface = tv({
  base: 'm-auto w-[calc(100vw-2rem)] rounded-2xl border border-line-soft bg-surface p-0 text-ink shadow-2xl backdrop:bg-paper/80 backdrop:backdrop-blur-sm',
  variants: {
    size: {
      sm: 'max-w-md',
      md: 'max-w-xl',
      lg: 'max-w-3xl',
      xl: 'max-w-[70rem]',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export function Dialog({ open, onClose, title, description, children, footer, size = 'md' }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector('h2')?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      onClose={(event) => {
        event.stopPropagation();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={dialogSurface({ size })}
    >
      {open && (
        <div className="flex max-h-[min(86dvh,900px)] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-line/70 px-5 py-4 sm:px-6">
            <div>
              <h2 tabIndex={-1} id={titleId} className="text-lg font-semibold tracking-[-0.02em] outline-none">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="mt-1 text-sm leading-6 text-ink-mute">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="grid size-10 shrink-0 place-items-center rounded-lg border border-transparent text-ink-mute transition-colors hover:border-line hover:bg-paper-deep hover:text-ink"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
          {children && <div className="scrollbar-thin overflow-y-auto px-5 py-5 sm:px-6">{children}</div>}
          {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line/70 bg-paper/60 px-5 py-4 sm:px-6">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Continue',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
