import { useState } from 'react';
import type { ReactNode } from 'react';

import { ArrowDownIcon, ArrowUpIcon, ChevronDownIcon } from '../components/icons';
import { EdgeSurface } from '../components/EdgeSurface';
import { ColumnDialog } from './ColumnDialog';
import type { ColumnFilter, ColumnOption } from './ColumnDialog';

/**
 * One column of a row table. `accessor` exposes the underlying value so later pages can
 * sort, filter and list options without reaching into the render function; `render` draws
 * the cell.
 */
export type TableColumn<Row> = {
  key: string;
  label: string;
  accessor: (row: Row) => unknown;
  render: (row: Row) => ReactNode;
  /** Values that never split: saved time, remaining retention days. */
  nowrap?: boolean;
  /** Class shared by the header and the body cells (monospaced values, the primary cell). */
  className?: string;
};

/** The applied order, used only to draw the header indicator; rows arrive already sorted. */
export type TableSort = { key: string; order: 1 | -1 };

export type DataTableProps<Row> = {
  /** Caption, table name and the shell's region name (e.g. 收藏条目). */
  label: string;
  columns: readonly TableColumn<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** Shown inside the table body when there is nothing to list. */
  empty: ReactNode;
  /** Makes the row itself the target: click and Enter/Space. */
  /** `viaKeyboard` lets the caller move focus into the target the way the user arrived. */
  onRowActivate?: (row: Row, origin: HTMLElement, viaKeyboard: boolean) => void;
  sort?: TableSort;
  /** Extension point for the shared column dialog (#22); the dialog itself lives there. */
  onHeaderActivate?: (columnKey: string) => void;
  /** Applied filter count per column key, drawn as a badge in the header. */
  filterCounts?: Readonly<Record<string, number>>;
  columnOptions?: Readonly<Record<string, readonly ColumnOption[]>>;
  /** Applied filter values are represented in option IDs, not cell render text. */
  filters?: Readonly<Record<string, string[]>>;
  onApplyColumn?: (key: string, value: ColumnFilter) => void;
  reducedMotion?: boolean;
};

/**
 * The one row table used by every collection-style page. All columns stay present at
 * every width: the list container is a `container-type: inline-size` box, and the ported
 * container query turns the table into a fixed, wrapping layout once that box is narrower
 * than the six columns need. Nothing is hidden and nothing clips behind a scroll edge.
 */
export function DataTable<Row>({
  label,
  columns,
  rows,
  rowKey,
  empty,
  onRowActivate,
  sort,
  onHeaderActivate,
  filterCounts,
  columnOptions = {},
  filters = {},
  onApplyColumn,
  reducedMotion = false,
}: DataTableProps<Row>) {
  const [dialogKey, setDialogKey] = useState<string | null>(null);
  const activeColumn = columns.find((column) => column.key === dialogKey) ?? null;
  const applied: ColumnFilter = {
    sort,
    values: filters[dialogKey ?? ''] ?? [],
  };
  return (
    <>
      <EdgeSurface as="section" className="table-shell" role="region" aria-label={`${label}表格`}>
        <div className="table-scroll" tabIndex={0}>
          <table className="data-table">
            <caption>{label}</caption>
            <thead>
              <tr>
                {columns.map((column) => {
                  const active = sort?.key === column.key;
                  const count = filterCounts?.[column.key] ?? filters[column.key]?.length ?? 0;
                  return (
                    <th
                      key={column.key}
                      scope="col"
                      className={cellClass(column)}
                      aria-sort={
                        active ? (sort?.order === 1 ? 'ascending' : 'descending') : undefined
                      }
                    >
                      <button
                        type="button"
                        className="dt__header"
                        tabIndex={
                          onHeaderActivate === undefined && onApplyColumn === undefined ? -1 : 0
                        }
                        aria-label={`${column.label}列排序与筛选`}
                        aria-haspopup={
                          onHeaderActivate === undefined && onApplyColumn === undefined
                            ? undefined
                            : 'dialog'
                        }
                        onClick={() => {
                          if (onHeaderActivate) onHeaderActivate(column.key);
                          else if (onApplyColumn) setDialogKey(column.key);
                        }}
                      >
                        {column.label}
                        <span aria-hidden="true" className="dt__sort">
                          {active ? (
                            sort?.order === 1 ? (
                              <ArrowUpIcon />
                            ) : (
                              <ArrowDownIcon />
                            )
                          ) : (
                            <ChevronDownIcon />
                          )}
                        </span>
                        {count > 0 ? <b>{count}</b> : null}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td className="dt__empty" colSpan={columns.length}>
                    {empty}
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    className={`dt__row${onRowActivate ? ' dt__row--target' : ''}`}
                    tabIndex={onRowActivate ? 0 : undefined}
                    onClick={
                      onRowActivate
                        ? (event) => onRowActivate(row, event.currentTarget, false)
                        : undefined
                    }
                    onKeyDown={
                      onRowActivate
                        ? (event) => {
                            if (event.key !== 'Enter' && event.key !== ' ') return;
                            event.preventDefault();
                            onRowActivate(row, event.currentTarget, true);
                          }
                        : undefined
                    }
                  >
                    {columns.map((column, index) =>
                      index === 0 ? (
                        <th key={column.key} scope="row" className={cellClass(column)}>
                          {column.render(row)}
                        </th>
                      ) : (
                        <td key={column.key} className={cellClass(column)}>
                          {column.render(row)}
                        </td>
                      ),
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </EdgeSurface>
      {onApplyColumn && (
        <ColumnDialog
          column={activeColumn}
          options={columnOptions[dialogKey ?? ''] ?? []}
          applied={applied}
          onApply={(key, value) => {
            onApplyColumn(key, value);
            setDialogKey(null);
          }}
          onClose={() => setDialogKey(null)}
          reducedMotion={reducedMotion}
        />
      )}
    </>
  );
}

function cellClass<Row>(column: TableColumn<Row>): string {
  return ['dt__cell', column.className, column.nowrap === true ? 'dt__cell--nowrap' : null]
    .filter((value): value is string => typeof value === 'string' && value !== '')
    .join(' ');
}
