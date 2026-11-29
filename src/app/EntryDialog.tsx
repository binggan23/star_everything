import { useEffect, useRef } from 'react';

import type { Folder, PlatformLabel } from '../data/collectionRepository';
import type { MetadataRecognizer } from '../domain/metadata';
import { Button } from '../components/Button';
import LaserFlow from '../components/rb/LaserFlow';
import { useAppearance } from './appearance';
import { EntryForm } from './EntryForm';
import type { EntryDraft, SubmitResult } from './EntryForm';
import { useLightTheme } from '../components/useLightTheme';

export type EntryDialogProps = {
  open: boolean;
  initial: EntryDraft;
  folders: readonly Folder[];
  platformLabels: readonly PlatformLabel[];
  recognizer: MetadataRecognizer | null;
  editing: boolean;
  onSubmit: (draft: EntryDraft) => Promise<SubmitResult>;
  onClose: () => void;
};

/** The one modal entry editor. Its controlled API is independent of any page or toolbar. */
export function EntryDialog({
  open,
  initial,
  folders,
  platformLabels,
  recognizer,
  editing,
  onSubmit,
  onClose,
}: EntryDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const previousOpen = useRef(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const { appearance } = useAppearance();
  const light = useLightTheme();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    if (open && !dialog.open) {
      const active = document.activeElement;
      returnFocus.current = active instanceof HTMLElement ? active : null;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
      if (previousOpen.current && returnFocus.current?.isConnected) returnFocus.current.focus();
    }
    previousOpen.current = open;
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={editing ? 'entry-dialog' : 'entry-dialog laser-shell'}
      aria-labelledby="entry-dialog-title"
      data-light-theme={light ? 'true' : undefined}
      data-reduced-motion={appearance.reducedMotion ? 'true' : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (open) onClose();
      }}
    >
      {!editing && (
        <div className="laser-wrap" aria-hidden="true">
          <LaserFlow
            surfaceRef={surfaceRef}
            beamPosition={0.5}
            color={light ? '#6b46ff' : '#3847ff'}
            intensity={light ? 1.8 : 1.2}
            flare={1.5}
            spread={1.5}
            spill={1}
            fog={0}
            dust={0}
            revealRadius={220}
            revealOpacity={0.6}
            beamWidth={1}
            streaks={0.6}
            dots={0}
            pulse={1}
            paused={appearance.reducedMotion}
            reducedMotion={appearance.reducedMotion}
            theme={light ? 'light' : 'dark'}
          />
        </div>
      )}
      <div ref={surfaceRef} className="dialog-surface entry-dialog-surface">
        <EntryForm
          key={`${editing ? 'edit' : 'create'}-${initial.folderIds.join('|')}`}
          initial={initial}
          folders={folders}
          platformLabels={platformLabels}
          recognizer={recognizer}
          submitLabel={editing ? '保存修改' : '保存收藏'}
          onSubmit={onSubmit}
          onCancel={onClose}
          autoFocus={editing}
        />
      </div>
    </dialog>
  );
}
