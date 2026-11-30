import { useMemo, useState } from 'react';

import type { Folder } from '../data/collectionRepository';
import { buildFolderTree, folderPath } from '../domain/collection';
import type { FolderNode } from '../domain/collection';
import { FolderIcon, FolderOpenIcon, MoreIcon } from '../components/icons';
import { Check } from '../components/Check';

export type FolderTreeProps = {
  folders: readonly Folder[];
  /** Folder id → number of entries in that folder and its descendants. */
  counts?: ReadonlyMap<string, number>;
  selectedId: string | null;
  onSelect: (folderId: string) => void;
  /**
   * Extension point for the per-folder actions (#24): when supplied, each row reveals a
   * named menu button on hover or focus. Opening it must not change the selection, so the
   * row itself stays the selection target.
   */
  onMenu?: (folderId: string, origin: HTMLElement) => void;
  /** Multi-select mode for the collection assignment tree (#23). */
  values?: readonly string[];
  onToggleValue?: (folderId: string) => void;
  label?: string;
  reducedMotion?: boolean;
};

type Context = {
  selectedId: string | null;
  folders: readonly Folder[];
  counts: ReadonlyMap<string, number> | undefined;
  onSelect: ((folderId: string) => void) | undefined;
  onMenu: ((folderId: string, origin: HTMLElement) => void) | undefined;
  values: readonly string[] | undefined;
  onToggleValue: ((folderId: string) => void) | undefined;
  collapsed: ReadonlySet<string>;
  toggle: (folderId: string) => void;
  reducedMotion: boolean | undefined;
};

/**
 * The collection hierarchy: expand/collapse on a leaf-aware row, per-folder entry counts,
 * and the selected folder plus its ancestor path highlighted. A long tree scrolls inside
 * its own panel instead of growing the page.
 *
 * A folder is open unless it was explicitly collapsed, so a just-created child shows up
 * where it landed without the tree having to re-seed its state.
 */
export function FolderTree({
  folders,
  counts,
  selectedId,
  onSelect,
  onMenu,
  values,
  onToggleValue,
  label = '收藏夹目录',
  reducedMotion,
}: FolderTreeProps) {
  // Siblings follow the prototype's order: shorter paths first, then the full path in
  // `localeCompare` order, so a tree reads the same as the finalized reference.
  const roots = useMemo(() => {
    const paths = new Map(folders.map((folder) => [folder.id, folderPath(folders, folder.id)]));
    const ordered = folders.slice().sort((left, right) => {
      const leftPath = paths.get(left.id) ?? '';
      const rightPath = paths.get(right.id) ?? '';
      return (
        leftPath.split(' / ').length - rightPath.split(' / ').length ||
        leftPath.localeCompare(rightPath)
      );
    });
    return buildFolderTree(ordered);
  }, [folders]);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());

  const toggle = (folderId: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });

  const pathSet = useMemo(() => {
    const parents = new Map(folders.map((folder) => [folder.id, folder.parentId]));
    const path = new Set<string>();
    let current = selectedId;
    while (current !== null && !path.has(current)) {
      path.add(current);
      current = parents.get(current) ?? null;
    }
    return path;
  }, [folders, selectedId]);

  const context: Context = {
    selectedId,
    folders,
    counts,
    onSelect,
    onMenu,
    values,
    onToggleValue,
    collapsed,
    toggle,
    reducedMotion,
  };

  return (
    <div
      className="ftree"
      role="tree"
      aria-label={label}
      aria-multiselectable={onToggleValue === undefined ? undefined : true}
    >
      {roots.map((node) => (
        <TreeNode key={node.folder.id} node={node} pathSet={pathSet} context={context} />
      ))}
    </div>
  );
}

function TreeNode({
  node,
  pathSet,
  context,
}: {
  node: FolderNode;
  pathSet: ReadonlySet<string>;
  context: Context;
}) {
  const { folder, children } = node;
  const multi = context.onToggleValue !== undefined;
  const hasChildren = children.length > 0;
  const open = hasChildren && !context.collapsed.has(folder.id);
  const selected = (
    multi ? (context.values ?? []) : context.selectedId === null ? [] : [context.selectedId]
  ).includes(folder.id);
  const count = context.counts?.get(folder.id);

  return (
    <div
      className={`ftree__node${pathSet.has(folder.id) ? ' onpath' : ''}`}
      role="treeitem"
      /* The name is the folder itself: the node also wraps the group of children and the
         entry count, which must not leak into the name of every ancestor. */
      aria-label={folder.name}
      aria-expanded={hasChildren ? open : undefined}
      aria-selected={selected}
    >
      <div className={`ftree__row${selected && !multi ? ' on' : ''}`}>
        {hasChildren ? (
          <button
            type="button"
            className={`ftree__chev${open ? ' is-open' : ''}`}
            onClick={() => context.toggle(folder.id)}
            aria-label={`${open ? '收起' : '展开'} ${folder.name}`}
          >
            {open ? <FolderOpenIcon /> : <FolderIcon />}
          </button>
        ) : (
          <span className="ftree__chev ftree__chev--leaf" aria-hidden="true">
            <FolderIcon />
          </span>
        )}

        {multi ? (
          <Check
            className="ftree__spring"
            label={folder.name}
            ariaLabel={folderPath(context.folders, folder.id)}
            checked={selected}
            onChange={() => context.onToggleValue?.(folder.id)}
            boxSize={18}
            fontSize={13}
            strike="none"
            reducedMotion={context.reducedMotion}
          />
        ) : (
          <button
            type="button"
            className="ftree__label"
            aria-current={selected ? 'page' : undefined}
            onClick={() => context.onSelect?.(folder.id)}
          >
            {folder.name}
          </button>
        )}

        {count !== undefined ? (
          <span className="ftree__count">
            <span className="sr-only">{count} 个条目</span>
            <span aria-hidden="true">{count}</span>
          </span>
        ) : null}

        {context.onMenu !== undefined ? (
          <button
            type="button"
            className="ftree__more icon-button"
            aria-label={`${folder.name} 操作`}
            onClick={(event) => context.onMenu?.(folder.id, event.currentTarget)}
          >
            <MoreIcon className="icon" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="ftree__children" role="group">
          {children.map((child) => (
            <TreeNode key={child.folder.id} node={child} pathSet={pathSet} context={context} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
