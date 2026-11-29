import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { collectFolderSubtree, folderPath, HOME_FOLDER_ID } from '../domain/collection';
import type { Entry, Folder, FolderDeleteMode } from '../data/collectionRepository';
import { Button } from '../components/Button';
import { FolderPlusIcon, MoveIcon, PencilIcon, TrashIcon, XIcon } from '../components/icons';

type Mode = 'menu' | 'create' | 'rename' | 'move' | 'delete' | null;

export type FolderPanelProps = {
  folders: readonly Folder[];
  folder: Folder;
  entries: readonly Entry[];
  onCreate: (folderId: string, name: string) => Promise<string | null>;
  onRename: (folderId: string, name: string) => Promise<string | null>;
  onMove: (folderId: string, parentId: string) => Promise<string | null>;
  onDelete: (folderId: string, mode: FolderDeleteMode) => Promise<string | null>;
  reducedMotion?: boolean;
  requestFolderId?: string | null;
  onRequestHandled?: () => void;
};

export function FolderPanel({
  folders,
  folder,
  entries,
  onCreate,
  onRename,
  onMove,
  onDelete,
  reducedMotion,
  requestFolderId,
  onRequestHandled,
}: FolderPanelProps) {
  const titleId = useId();
  const nameId = useId();
  const errorId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const [mode, setMode] = useState<Mode>(null);
  const [targetId, setTargetId] = useState(folder.id);
  const [name, setName] = useState('');
  const [parent, setParent] = useState(HOME_FOLDER_ID);
  const [deleteMode, setDeleteMode] = useState<FolderDeleteMode>('move-entries-to-home');
  const [error, setError] = useState<string | null>(null);
  const target = folders.find((candidate) => candidate.id === targetId) ?? folder;
  const subtree = useMemo(() => collectFolderSubtree(folders, [target.id]), [folders, target.id]);
  const affectedEntries = entries.filter((entry) =>
    entry.folderIds.some((id) => subtree.has(id)),
  ).length;

  useEffect(() => {
    if (requestFolderId === null || requestFolderId === undefined) return;
    const requestTarget = folders.find((candidate) => candidate.id === requestFolderId);
    if (!requestTarget) return;
    setTargetId(requestTarget.id);
    setMode('menu');
    setName('');
    setParent(requestTarget.parentId ?? HOME_FOLDER_ID);
    setDeleteMode('move-entries-to-home');
    setError(null);
    onRequestHandled?.();
  }, [requestFolderId, folders, onRequestHandled]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (mode !== null && dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } else if (mode === null && dialog?.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
    if (mode === 'create' || mode === 'rename') nameRef.current?.focus();
  }, [mode]);

  useEffect(() => {
    if (mode === null) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode]);

  function open(nextMode: Exclude<Mode, null>, id = folder.id, trigger?: HTMLElement) {
    triggerRef.current =
      trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setTargetId(id);
    setMode(nextMode);
    setName(nextMode === 'rename' ? (folders.find((item) => item.id === id)?.name ?? '') : '');
    setParent(folders.find((item) => item.id === id)?.parentId ?? HOME_FOLDER_ID);
    setDeleteMode('move-entries-to-home');
    setError(null);
  }

  function close() {
    setMode(null);
    setError(null);
    requestAnimationFrame(() => {
      const trigger = triggerRef.current;
      if (trigger?.isConnected) trigger.focus();
      triggerRef.current = null;
    });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if ((mode === 'create' || mode === 'rename') && trimmed !== '') {
      const existing = folders.some(
        (candidate) =>
          candidate.id !== (mode === 'rename' ? target.id : '') &&
          candidate.parentId === (mode === 'create' ? target.id : target.parentId) &&
          candidate.name.localeCompare(trimmed, undefined, { sensitivity: 'accent' }) === 0,
      );
      if (existing) {
        setError('同级收藏夹已存在。');
        nameRef.current?.focus();
        return;
      }
    }
    const result =
      mode === 'create'
        ? await onCreate(target.id, name)
        : mode === 'rename'
          ? await onRename(target.id, name)
          : mode === 'move'
            ? await onMove(target.id, parent)
            : null;
    if (result === null) close();
    else {
      setError(result);
      nameRef.current?.focus();
    }
  }

  async function confirmDelete() {
    try {
      const result = await onDelete(target.id, deleteMode);
      if (result === null) close();
      else setError(result);
    } catch {
      setError('无法删除收藏夹，请重试。');
    }
  }

  const subfolderCount = Math.max(0, subtree.size - 1);
  const choices =
    mode === 'menu' ? (
      <div className="folder-menu-actions">
        <Button onClick={() => open('create', target.id)}>
          <FolderPlusIcon className="icon" />
          新建子收藏夹
        </Button>
        {target.id !== HOME_FOLDER_ID ? (
          <>
            <Button onClick={() => open('rename', target.id)}>
              <PencilIcon className="icon" />
              重命名
            </Button>
            <Button onClick={() => open('move', target.id)}>
              <MoveIcon className="icon" />
              移动
            </Button>
            <Button tone="danger" onClick={() => open('delete', target.id)}>
              <TrashIcon className="icon" />
              删除
            </Button>
          </>
        ) : null}
      </div>
    ) : mode === 'delete' ? (
      <form
        className="dialog-body"
        onSubmit={(event) => {
          event.preventDefault();
          void confirmDelete();
        }}
      >
        <p className="confirm-impact">
          涉及 {subtree.size} 个收藏夹及 {affectedEntries} 条收藏。
        </p>
        {affectedEntries > 0 ? (
          <fieldset className="delete-choices" aria-label="处理收藏">
            <legend>处理收藏</legend>
            <label>
              <input
                type="radio"
                name="deleteMode"
                checked={deleteMode === 'move-entries-to-home'}
                onChange={() => setDeleteMode('move-entries-to-home')}
              />
              移入 Home
            </label>
            <label>
              <input
                type="radio"
                name="deleteMode"
                checked={deleteMode === 'trash-tree'}
                onChange={() => setDeleteMode('trash-tree')}
              />
              连同收藏夹移入回收站
            </label>
          </fieldset>
        ) : null}
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <Actions reducedMotion={reducedMotion} cancel={close} submit="删除" danger />
      </form>
    ) : (
      <form className="dialog-body" onSubmit={(event) => void submit(event)} noValidate>
        {mode === 'move' ? (
          <div className="field">
            <label htmlFor={nameId}>移动到</label>
            <select
              id={nameId}
              value={parent}
              aria-invalid={error !== null}
              aria-describedby={error ? errorId : undefined}
              autoFocus
              onChange={(event) => {
                setParent(event.target.value);
                setError(null);
              }}
            >
              {folders
                .filter((candidate) => !subtree.has(candidate.id))
                .map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {folderPath(folders, candidate.id)}
                  </option>
                ))}
            </select>
          </div>
        ) : (
          <div className="field">
            <label htmlFor={nameId}>名称</label>
            <input
              ref={nameRef}
              id={nameId}
              value={name}
              autoComplete="off"
              aria-invalid={error !== null}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
            />
          </div>
        )}
        {error ? (
          <p id={errorId} className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <Actions
          reducedMotion={reducedMotion}
          cancel={close}
          submit={mode === 'move' ? '移动' : mode === 'rename' ? '保存' : '创建'}
        />
      </form>
    );

  const title =
    mode === 'menu'
      ? target.name
      : mode === 'create'
        ? '新建子收藏夹'
        : mode === 'rename'
          ? '重命名'
          : mode === 'move'
            ? '移动收藏夹'
            : `删除${target.name}？`;
  return (
    <>
      <div className="folder-panel">
        <Button
          tone="primary"
          className="folder-create-btn"
          onClick={() =>
            open(
              'create',
              folder.id,
              document.activeElement instanceof HTMLElement ? document.activeElement : undefined,
            )
          }
          reducedMotion={reducedMotion}
        >
          <FolderPlusIcon className="icon" />
          新增收藏夹
        </Button>
      </div>
      <dialog
        ref={dialogRef}
        className="app-dialog folder-dialog"
        data-reduced-motion={reducedMotion ? 'true' : undefined}
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            close();
          }
        }}
        onClose={() => {
          if (mode !== null) close();
        }}
      >
        {mode ? (
          <>
            <div className="dialog-head">
              <h2 id={titleId}>{title}</h2>
              <button className="icon-button" type="button" aria-label="关闭" onClick={close}>
                <XIcon className="icon" />
              </button>
            </div>
            {choices}
          </>
        ) : null}
      </dialog>
    </>
  );
}

function Actions({
  reducedMotion,
  cancel,
  submit,
  danger = false,
}: {
  reducedMotion?: boolean;
  cancel: () => void;
  submit: string;
  danger?: boolean;
}) {
  return (
    <div className="dialog-actions">
      <Button type="button" onClick={cancel} reducedMotion={reducedMotion}>
        取消
      </Button>
      <Button type="submit" tone={danger ? 'danger' : 'primary'} reducedMotion={reducedMotion}>
        {submit}
      </Button>
    </div>
  );
}

export type { FolderDeleteMode };
