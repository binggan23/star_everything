import type { Entry, Folder } from '../data/collectionRepository';
import { entryFolderPaths, platformTone, primaryValue, shownDate } from './entryDisplay';
import type { TableColumn } from './DataTable';

/**
 * The shared six columns for live entries: primary value, platform, author, content
 * labels, the collections the entry belongs to, and the saved time. Every page that lists
 * entries uses these columns so the table, its widths and its dialogs stay one feature.
 */
export function entryColumns(folders: readonly Folder[]): TableColumn<Entry>[] {
  return [
    {
      key: 'title',
      label: '标题',
      className: 'dt__cell--primary',
      accessor: primaryValue,
      render: (entry) => (
        <span className="title-cell">
          <span className="title">{primaryValue(entry)}</span>
        </span>
      ),
    },
    {
      key: 'platform',
      label: '平台',
      accessor: (entry) => entry.platformLabelName,
      render: (entry) =>
        entry.platformLabelName === null ? (
          <span className="dt__muted">—</span>
        ) : (
          <span className={`tag ${platformTone(entry.platformLabelName)}`}>
            {entry.platformLabelName}
          </span>
        ),
    },
    {
      key: 'author',
      label: '作者',
      accessor: (entry) => entry.author,
      render: (entry) => entry.author ?? <span className="dt__muted">—</span>,
    },
    {
      key: 'labels',
      label: '内容标签',
      accessor: (entry) => entry.contentLabels,
      render: (entry) =>
        entry.contentLabels.length === 0 ? (
          <span className="dt__muted">—</span>
        ) : (
          entry.contentLabels.map((label) => (
            <span key={label} className="tag gray">
              {label}
            </span>
          ))
        ),
    },
    {
      key: 'folders',
      label: '收藏夹',
      accessor: (entry) => entryFolderPaths(entry, folders),
      render: (entry) => {
        const paths = entryFolderPaths(entry, folders);
        return paths.length === 0 ? (
          <span className="dt__muted">—</span>
        ) : (
          paths.map((path) => (
            <span key={path} className="tag gray" title={path}>
              {path.split(' / ').at(-1)}
            </span>
          ))
        );
      },
    },
    {
      key: 'date',
      label: '保存时间',
      nowrap: true,
      accessor: (entry) => entry.createdAt,
      render: (entry) => (
        <time className="mono" dateTime={entry.createdAt}>
          {shownDate(entry.createdAt)}
        </time>
      ),
    },
  ];
}

/** Newest created first, which stays the default order on every entry list. */
export function newestFirst(entries: readonly Entry[]): Entry[] {
  return entries.slice().sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}
