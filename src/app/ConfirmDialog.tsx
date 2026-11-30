import { useEffect, useId, useRef } from 'react';
import { Button } from '../components/Button';
import { XIcon } from '../components/icons';
import type { ReactNode } from 'react';

export type ConfirmDialogProps = {
  title: string;
  children?: ReactNode;
  description?: string;
  closeOnConfirm?: boolean;
  /** Use the shared app dialog layout instead of the legacy compact confirmation. */
  variant?: 'legacy' | 'shared';
  confirmLabel: string;
  /** App-controlled motion preference; skips the entrance animation when reduced. */
  reducedMotion?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * A blocking confirmation around an irreversible change. Opened as a native modal where
 * supported; environments without `showModal` (such as jsdom) fall back to `open`.
 */
export function ConfirmDialog({
  title,
  children,
  description,
  closeOnConfirm = false,
  variant = 'legacy',
  confirmLabel,
  reducedMotion = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null || dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }, []);

  function cancel() {
    dialogRef.current?.close?.();
    onCancel();
  }

  return (
    <dialog
      ref={dialogRef}
      className={variant === 'shared' ? 'shared-confirm-dialog' : 'confirm-dialog'}
      data-reduced-motion={reducedMotion ? 'true' : undefined}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
    >
      {variant === 'shared' ? (
        <>
          <header className="dialog-head">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="icon-button" aria-label="关闭" onClick={cancel}>
              <XIcon className="icon" />
            </button>
          </header>
          <div className="dialog-body">
            {description && (
              <p className="confirm-impact" id={descriptionId}>
                {description}
              </p>
            )}
            {children}
            <footer className="dialog-actions">
              <Button type="button" autoFocus onClick={cancel}>
                取消
              </Button>
              <Button
                type="button"
                tone="danger"
                onClick={() => {
                  if (closeOnConfirm) dialogRef.current?.close?.();
                  onConfirm();
                }}
              >
                {confirmLabel}
              </Button>
            </footer>
          </div>
        </>
      ) : (
        <>
          <h2 id={titleId}>{title}</h2>
          {description && (
            <p className="confirm-impact" id={descriptionId}>
              {description}
            </p>
          )}
          {children}
          <div className="form-actions">
            <button type="button" className="secondary" autoFocus onClick={cancel}>
              取消
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                if (closeOnConfirm) dialogRef.current?.close?.();
                onConfirm();
              }}
            >
              {confirmLabel}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
