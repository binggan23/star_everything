import type { Entry, Folder } from '../../data/collectionRepository';
import type { ColumnFilter, ColumnOption } from '../ColumnDialog';
import { DataTable, type TableColumn, type TableSort } from '../DataTable';
import { EntryDetail } from '../EntryDetail';
import { detailPlacement, useViewportWidth } from '../detailLayout';
import type { DetailTarget } from '../EntryDetail';

export type FilterPageProps = {
  entries: readonly Entry[];
  rows: readonly Entry[];
  folders: readonly Folder[];
  columns: readonly TableColumn<Entry>[];
  options: Readonly<Record<string, readonly ColumnOption[]>>;
  filters: Readonly<Record<string, string[]>>;
  sort: TableSort;
  query: string;
  detail: DetailTarget | null;
  reducedMotion: boolean;
  empty: string;
  onSearch: (value: string) => void;
  onApplyColumn: (key: string, value: ColumnFilter) => void;
  onRemoveFilter: (key: string, value: string) => void;
  onClearFilters: () => void;
  onActivateEntry: (entry: Entry, origin: HTMLElement) => void;
  onCloseDetail: () => void;
  onEdit: (id: string) => void;
  onDiscard: (id: string) => void;
};

export function FilterPage({
  entries,
  rows,
  folders,
  columns,
  options,
  filters,
  sort,
  query,
  detail,
  reducedMotion,
  empty,
  onSearch,
  onApplyColumn,
  onRemoveFilter,
  onClearFilters,
  onActivateEntry,
  onCloseDetail,
  onEdit,
  onDiscard,
}: FilterPageProps) {
  const width = useViewportWidth();
  const placement = detail ? detailPlacement('left', width) : undefined;
  const layout = ['filter-page', 'collection-layout', detail ? 'has-detail has-detail--left' : null]
    .filter(Boolean)
    .join(' ');
  const detailNode = detail && (
    <EntryDetail
      target={detail}
      side="left"
      folders={folders}
      reducedMotion={reducedMotion}
      onClose={onCloseDetail}
      onEdit={onEdit}
      onDiscard={onDiscard}
    />
  );

  return (
    <div className={layout} data-detail-placement={placement}>
      <div className="collection-main">
        <DataTable
          label="收藏条目"
          columns={columns}
          rows={rows}
          rowKey={(entry) => entry.id}
          empty={empty}
          onRowActivate={onActivateEntry}
          sort={sort}
          filters={filters}
          columnOptions={options}
          onApplyColumn={onApplyColumn}
          query={query}
          onSearch={onSearch}
          onRemoveFilter={onRemoveFilter}
          onClearFilters={onClearFilters}
          reducedMotion={reducedMotion}
        />
      </div>
      {detailNode}
      <span className="sr-only" role="status">
        {rows.length} 条匹配收藏，共 {entries.length} 条
      </span>
    </div>
  );
}
