import { useEffect, useRef } from 'react';

import type { Entry, Folder } from '../data/collectionRepository';
import { EdgeSurface } from '../components/EdgeSurface';
import { PencilIcon, RotateCcwIcon, TrashIcon, XIcon } from '../components/icons';
import { entryFolderPaths, platformTone, primaryValue } from './entryDisplay';
import { detailPlacement, useViewportWidth } from './detailLayout';
import type { DetailPlacement, DetailSide } from './detailLayout';
import type { TrashItem } from '../data/collectionRepository';

/** What the pane is showing: a live entry, or an item waiting in the trash. */
export type DetailTarget = (
  { kind: 'entry'; entry: Entry } | { kind: 'trash'; item: TrashItem; entry: Entry | null }
) & {
  /** The keyboard opened the pane, so it may take focus; a click leaves focus on the row. */
  viaKeyboard?: boolean;
};

export type EntryDetailProps = {
  target: DetailTarget;
  /** Collections opens on the right; filter and trash open on the left. */
  side: DetailSide;
  folders: readonly Folder[];
  reducedMotion: boolean;
  onClose: () => void;
  onEdit?: (id: string) => void;
  onDiscard?: (id: string) => void;
  onRestore?: (id: string) => void;
  onPurge?: (id: string) => void;
};

/**
 * A row detail beside the list, not a modal: it is a sibling of the list grid, shares its
 * height and slides in from its own edge. Where the list would lose usable column width
 * the same pane becomes a dismissible sheet over the list; closing it hands the list and
 * the folder tree back.
 */
export function EntryDetail({
  target,
  side,
  folders,
  reducedMotion,
  onClose,
  onEdit,
  onDiscard,
  onRestore,
  onPurge,
}: EntryDetailProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const width = useViewportWidth();
  const placement: DetailPlacement = detailPlacement(side, width);
  const trash = target.kind === 'trash';

  useEffect(() => {
    // The pane is not modal: it only moves focus into itself when the keyboard opened it,
    // so a mouse click does not leave a focus ring on the close control. Either way focus
    // returns to the row when the pane closes.
    if (target.viaKeyboard) closeRef.current?.focus();
  }, [target]);

  const source = target.entry;
  const title = trash
    ? (target.entry === null ? '' : primaryValue(target.entry)) || target.item.label
    : primaryValue(target.entry);

  return (
    <EdgeSurface
      as="section"
      className={`detail-pane detail-pane--${side}`}
      aria-label={trash ? '回收站项目详情' : '收藏详情'}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onClose();
      }}
      data-placement={placement}
      data-side={side}
      data-reduced-motion={reducedMotion ? 'true' : undefined}
    >
      <header className="detail-head">
        <h2>{title}</h2>
        <div className="detail-head-actions">
          {trash ? (
            <>
              <IconAction label="恢复" onClick={() => onRestore?.(target.item.id)}>
                <RotateCcwIcon className="icon" />
              </IconAction>
              <IconAction label="永久删除" tone="danger" onClick={() => onPurge?.(target.item.id)}>
                <TrashIcon className="icon" />
              </IconAction>
            </>
          ) : (
            <>
              <IconAction label="编辑" onClick={() => onEdit?.(target.entry.id)}>
                <PencilIcon className="icon" />
              </IconAction>
              <IconAction
                label="移入回收站"
                tone="danger"
                onClick={() => onDiscard?.(target.entry.id)}
              >
                <TrashIcon className="icon" />
              </IconAction>
            </>
          )}
          <button
            ref={closeRef}
            type="button"
            className="icon-button"
            aria-label="关闭详情"
            onClick={onClose}
          >
            <XIcon className="icon" />
          </button>
        </div>
      </header>

      <div className="detail-body">
        {source?.url != null ? (
          <a className="detail-url" href={source.url} target="_blank" rel="noreferrer">
            {source.url}
          </a>
        ) : null}
        <dl className="detail-list">
          {trash ? (
            <>
              <dt>类型</dt>
              <dd>{target.item.kind === 'collection' ? '收藏夹删除组' : '收藏条目'}</dd>
              <dt>删除时间</dt>
              <dd className="mono">{target.item.deletedAt.slice(0, 10)}</dd>
              <dt>剩余天数</dt>
              <dd className="mono">{target.item.retentionDays} 天</dd>
            </>
          ) : null}
          {source?.author != null ? (
            <>
              <dt>作者</dt>
              <dd>{source.author}</dd>
            </>
          ) : null}
          {source?.platformLabelName != null ? (
            <>
              <dt>平台</dt>
              <dd>
                <span className={`tag ${platformTone(source.platformLabelName)}`}>
                  {source.platformLabelName}
                </span>
              </dd>
            </>
          ) : null}
          {source !== null && source.contentLabels.length > 0 ? (
            <>
              <dt>内容标签</dt>
              <dd>
                {source.contentLabels.map((label) => (
                  <span key={label} className="tag gray">
                    {label}
                  </span>
                ))}
              </dd>
            </>
          ) : null}
          {source !== null && source.folderIds.length > 0 ? (
            <>
              <dt>收藏夹</dt>
              <dd>
                {entryFolderPaths(source, folders).map((path) => (
                  // The tag reads as the collection name, as in the prototype; the full
                  // path stays the accessible name and the tooltip, because a name alone
                  // is ambiguous between same-named collections.
                  <span key={path} className="tag gray" title={path} aria-label={path}>
                    {path.split(' / ').at(-1)}
                  </span>
                ))}
              </dd>
            </>
          ) : null}
          {!trash && source !== null ? (
            <>
              <dt>保存时间</dt>
              <dd className="mono">{source.createdAt.slice(0, 10)}</dd>
            </>
          ) : null}
        </dl>
      </div>
    </EdgeSurface>
  );
}

function IconAction({
  label,
  tone,
  onClick,
  children,
}: {
  label: string;
  tone?: 'danger';
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={`icon-button${tone === 'danger' ? ' danger' : ''}`}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
