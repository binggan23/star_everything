import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

import { Button } from './Button';
import { XIcon } from './icons';

export type DialogAction = {
  title: string;
  body: ReactNode;
  /** Return `false` to keep the dialog open, e.g. after a validation failure. */
  submit?: (data: Record<string, FormDataEntryValue>, form: HTMLFormElement) => false | void;
  submitLabel?: string;
  danger?: boolean;
  /** Motion preference forwarded to the dialog's controls. */
  reducedMotion?: boolean;
};

export type ActionDialogProps = {
  action: DialogAction | null;
  onClose: () => void;
};

/**
 * The shared form dialog: a title, a body and one submit action. Opened as a native modal
 * where supported; environments without `showModal` (such as jsdom) fall back to `open`.
 */
export function ActionDialog({ action, onClose }: ActionDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const open = action !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      data-reduced-motion={action?.reducedMotion ? 'true' : undefined}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {action !== null ? (
        <>
          <div className="dialog-head">
            <h2 id={titleId}>{action.title}</h2>
            <button type="button" className="icon-button" onClick={onClose} aria-label="关闭">
              <XIcon className="icon" />
            </button>
          </div>
          <form
            className="dialog-body"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = Object.fromEntries(new FormData(form).entries());
              if (action.submit?.(data, form) === false) return;
              onClose();
            }}
          >
            {action.body}
            {action.submit ? (
              <div className="dialog-actions">
                <Button type="button" reducedMotion={action.reducedMotion} onClick={onClose}>
                  取消
                </Button>
                <Button
                  type="submit"
                  tone={action.danger ? 'danger' : 'primary'}
                  reducedMotion={action.reducedMotion}
                >
                  {action.submitLabel ?? '确认'}
                </Button>
              </div>
            ) : null}
          </form>
        </>
      ) : null}
    </dialog>
  );
}
