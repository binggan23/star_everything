import { useMemo } from 'react';
import type { ReactNode } from 'react';

import type { Entry, Folder } from '../../data/collectionRepository';
import { collectFolderSubtree } from '../../domain/collection';
import { useViewportWidth, detailPlacement } from '../detailLayout';
import type { DetailSide } from '../detailLayout';
import { DataTable } from '../DataTable';
import { entryColumns } from '../entryColumns';
import { folderPath } from '../../domain/collection';
import { FolderTree } from '../FolderTree';

export type CollectionsPageProps = {
  folders: readonly Folder[];
  /** Every entry, used only to count each collection's subtree. */
  entries: readonly Entry[];
  /** Entries already narrowed by the page's search and label filters. */
  visibleEntries: readonly Entry[];
  selectedFolderId: string;
  onSelectFolder: (folderId: string) => void;
  onMenuFolder?: (folderId: string, origin: HTMLElement) => void;
  /** Folder management keeps its existing controls here until #24 replaces them. */
  treeFooter?: ReactNode;
  onActivateEntry: (entry: Entry, origin: HTMLElement) => void;
  empty: string;
  detailSide?: DetailSide;
  detail?: ReactNode;
  reducedMotion: boolean;
  filters: Readonly<Record<string, string[]>>;
  sort: { key: string; order: 1 | -1 };
  query: string;
  onSearch: (value: string) => void;
  onRemoveFilter: (key: string, value: string) => void;
  onClearFilters: () => void;
  columnOptions: Readonly<Record<string, readonly import('../ColumnDialog').ColumnOption[]>>;
  onApplyColumn: (key: string, value: import('../ColumnDialog').ColumnFilter) => void;
};

/**
 * Collections: the folder hierarchy and the rows of the selected folder plus every
 * descendant collection. The row detail is a sibling pane of the list, so opening it never
 * covers the tree once it docks and never blocks the list once it is closed.
 */
export function CollectionsPage({
  folders,
  entries,
  visibleEntries,
  selectedFolderId,
  onSelectFolder,
  onMenuFolder,
  treeFooter,
  onActivateEntry,
  empty,
  detailSide = 'right',
  detail,
  reducedMotion,
  filters,
  sort,
  query,
  onSearch,
  onRemoveFilter,
  onClearFilters,
  columnOptions,
  onApplyColumn,
}: CollectionsPageProps) {
  const width = useViewportWidth();

  const subtree = useMemo(
    () => collectFolderSubtree(folders, [selectedFolderId]),
    [folders, selectedFolderId],
  );

  // Counts use the same subtree rule as the list, so a number always explains its rows.
  const counts = useMemo(() => {
    const subtreeOf = new Map(
      folders.map((folder) => [folder.id, collectFolderSubtree(folders, [folder.id])]),
    );
    const byFolder = new Map<string, number>();
    for (const folder of folders) {
      const reach = subtreeOf.get(folder.id) ?? new Set<string>();
      byFolder.set(
        folder.id,
        entries.filter((entry) => entry.folderIds.some((id) => reach.has(id))).length,
      );
    }
    return byFolder;
  }, [folders, entries]);

  const columns = useMemo(() => entryColumns(folders), [folders]);
  const rows = useMemo(() => {
    const collator = new Intl.Collator('zh', { numeric: true, sensitivity: 'base' });
    const column = columns.find((candidate) => candidate.key === sort.key) ?? columns[5]!;
    return visibleEntries
      .filter((entry) => {
        if (!entry.folderIds.some((id) => subtree.has(id))) return false;
        const searchable = [
          entry.title ?? '',
          entry.url ?? '',
          entry.author ?? '',
          entry.platformLabelName ?? '',
          ...entry.contentLabels,
          ...entry.folderIds.map((id) => folderPath(folders, id)),
        ]
          .join(' ')
          .toLocaleLowerCase();
        const normalizedQuery = query.trim().toLocaleLowerCase();
        if (normalizedQuery && !searchable.includes(normalizedQuery)) return false;
        if (filters.platform?.length && !filters.platform.includes(entry.platformLabelId ?? ''))
          return false;
        if (
          filters.labels?.length &&
          !entry.contentLabels.some((label) => filters.labels?.includes(label))
        )
          return false;
        if (filters.folders?.length) {
          const allowed = new Set(
            filters.folders.flatMap((id) => [...collectFolderSubtree(folders, [id])]),
          );
          if (!entry.folderIds.some((id) => allowed.has(id))) return false;
        }
        return true;
      })
      .slice()
      .sort(
        (left, right) =>
          sort.order *
          collator.compare(
            String(column.accessor(left) ?? ''),
            String(column.accessor(right) ?? ''),
          ),
      );
  }, [visibleEntries, subtree, columns, sort, filters, folders, query]);

  // The tree is the grid's first track; the row detail is the last one when it docks.
  const layout = [
    'collection-layout',
    'collection-layout--tree',
    detail ? 'has-detail' : null,
    detail ? `has-detail--${detailSide}` : null,
  ]
    .filter((value): value is string => value !== null)
    .join(' ');

  return (
    <div
      className={layout}
      data-detail-placement={detail ? detailPlacement(detailSide, width) : undefined}
    >
      <div className="tree-panel" aria-label="收藏夹">
        <div className="tree-scroll">
          <FolderTree
            folders={folders}
            counts={counts}
            selectedId={selectedFolderId}
            onSelect={onSelectFolder}
            onMenu={onMenuFolder}
            reducedMotion={reducedMotion}
          />
        </div>
        {treeFooter}
      </div>

      <section className="collection-main">
        <DataTable
          label="收藏条目"
          columns={columns}
          rows={rows}
          rowKey={(entry) => entry.id}
          empty={empty}
          onRowActivate={onActivateEntry}
          sort={sort}
          filters={filters}
          columnOptions={columnOptions}
          onApplyColumn={onApplyColumn}
          query={query}
          onSearch={onSearch}
          onRemoveFilter={onRemoveFilter}
          onClearFilters={onClearFilters}
          reducedMotion={reducedMotion}
        />
      </section>

      {detail}
    </div>
  );
}
