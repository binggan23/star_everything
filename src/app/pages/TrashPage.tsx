import { useMemo, useState } from 'react';

import type { TrashItem } from '../../data/collectionRepository';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../ConfirmDialog';
import { EdgeSurface } from '../../components/EdgeSurface';
import { EntryDetail } from '../EntryDetail';
import type { DetailTarget } from '../EntryDetail';
import { detailPlacement, useViewportWidth } from '../detailLayout';
import { DataTable } from '../DataTable';
import type { TableColumn, TableSort } from '../DataTable';
import type { ColumnFilter, ColumnOption } from '../ColumnDialog';
import { trashKindLabel } from '../entryDisplay';

export type TrashPageProps = {
  items: readonly TrashItem[];
  reducedMotion: boolean;
  onRestore: (id: string) => void;
  onPurge: (id: string) => void;
  onClearAll: () => void;
};

type Pending = { kind: 'item'; item: TrashItem } | { kind: 'all' } | null;

export function TrashPage({
  items,
  reducedMotion,
  onRestore,
  onPurge,
  onClearAll,
}: TrashPageProps) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<TableSort>({ key: 'deletedAt', order: -1 });
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const [detail, setDetail] = useState<{ target: DetailTarget; origin: HTMLElement } | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const width = useViewportWidth();
  const columns: TableColumn<TrashItem>[] = [
    { key: 'label', label: '名称', accessor: (item) => item.label, render: (item) => item.label },
    {
      key: 'kind',
      label: '类型',
      accessor: (item) => item.kind,
      render: (item) => trashKindLabel(item.kind),
      nowrap: true,
    },
    {
      key: 'deletedAt',
      label: '删除时间',
      accessor: (item) => item.deletedAt,
      render: (item) => item.deletedAt.slice(0, 10),
      nowrap: true,
    },
    {
      key: 'retentionDays',
      label: '剩余天数',
      accessor: (item) => item.retentionDays,
      render: (item) => <span className="tag violet">{item.retentionDays} 天</span>,
      nowrap: true,
    },
  ];
  const options: Record<string, ColumnOption[]> = {
    kind: [
      { value: 'entry', label: trashKindLabel('entry') },
      { value: 'collection', label: trashKindLabel('collection') },
    ],
  };
  const rows = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    const collator = new Intl.Collator('zh', { numeric: true, sensitivity: 'base' });
    const key = sort.key as keyof TrashItem;
    return items
      .filter((item) => {
        if (
          q &&
          `${item.label} ${trashKindLabel(item.kind)} ${item.deletedAt} ${item.retentionDays}`
            .toLocaleLowerCase()
            .indexOf(q) < 0
        )
          return false;
        return !filters.kind?.length || filters.kind.includes(item.kind);
      })
      .sort((a, b) => sort.order * collator.compare(String(a[key] ?? ''), String(b[key] ?? '')));
  }, [items, query, sort, filters]);
  const placement = detail ? detailPlacement('left', width) : undefined;
  const applyColumn = (key: string, value: ColumnFilter) => {
    setFilters((current) => ({ ...current, [key]: value.values }));
    if (value.sort) setSort(value.sort);
  };
  const requestPurge = (id: string) => {
    const item = items.find((candidate) => candidate.id === id);
    if (item) setPending({ kind: 'item', item });
  };

  return (
    <div
      className={`trash-page collection-layout${detail ? ' has-detail has-detail--left' : ''}`}
      data-detail-placement={placement}
    >
      <div className="collection-main">
        <div className="toolbar">
          <label className="search">
            <input
              type="search"
              aria-label="搜索回收站"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <Button
            type="button"
            tone="danger"
            disabled={items.length === 0}
            onClick={() => setPending({ kind: 'all' })}
          >
            清空回收站
          </Button>
        </div>
        <DataTable
          label="回收站项目"
          columns={columns}
          rows={rows}
          rowKey={(item) => item.id}
          empty={items.length ? '没有匹配结果。' : '回收站是空的。'}
          sort={sort}
          filters={filters}
          columnOptions={options}
          onApplyColumn={applyColumn}
          query={query}
          onClearFilters={() => {
            setQuery('');
            setFilters({});
          }}
          reducedMotion={reducedMotion}
          onRowActivate={(item, origin, viaKeyboard) =>
            setDetail({ target: { kind: 'trash', item, entry: null, viaKeyboard }, origin })
          }
        />
      </div>
      {detail && (
        <EntryDetail
          target={detail.target}
          side="left"
          folders={[]}
          reducedMotion={reducedMotion}
          onClose={() => setDetail(null)}
          onRestore={onRestore}
          onPurge={requestPurge}
        />
      )}
      {pending && (
        <ConfirmDialog
          variant="shared"
          title={pending.kind === 'all' ? '清空回收站？' : '永久删除？'}
          confirmLabel={pending.kind === 'all' ? '清空回收站' : '永久删除'}
          reducedMotion={reducedMotion}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            if (pending.kind === 'all') onClearAll();
            else onPurge(pending.item.id);
            setPending(null);
          }}
        >
          <p className="confirm-impact">
            {pending.kind === 'all'
              ? `回收站中的 ${items.length} 个项目将被永久删除，无法恢复。`
              : `将永久删除「${pending.item.label}」，无法恢复。`}
          </p>
        </ConfirmDialog>
      )}
      <span className="sr-only" role="status">
        {rows.length} 个匹配项目，共 {items.length} 个回收站项目
      </span>
    </div>
  );
}
