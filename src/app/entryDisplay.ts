import type { Entry } from '../data/collectionRepository';
import { folderPath } from '../domain/collection';
import type { Folder } from '../data/collectionRepository';

/**
 * Values the entry table and the row detail both read. The primary value falls back from
 * the title to the URL and then the author, because an entry may have only one of them.
 */
export function primaryValue(entry: Entry): string {
  return entry.title ?? entry.url ?? entry.author ?? '';
}

/** Saved time is shown by date; the full timestamp stays in the element's `dateTime`. */
export function shownDate(value: string): string {
  return value.slice(0, 10);
}

/** Prototype tag tones for the two platforms users see most; everything else is neutral. */
export function platformTone(name: string | null): string {
  if (name === '小红书') return 'violet';
  if (name === 'Bilibili') return 'blue';
  return '';
}

/** Full collection paths for an entry, sorted so multiple memberships read stably. */
/**
 * The collection paths of an entry, in membership order. The prototype renders them in the
 * order the entry joined them, so a tag list never reshuffles when a path is renamed.
 */
export function entryFolderPaths(entry: Entry, folders: readonly Folder[]): string[] {
  return entry.folderIds.map((id) => folderPath(folders, id)).filter((path) => path !== '');
}

/** The last segment of a collection path, used in the table's narrow folder cells. */
export function folderLeaf(path: string): string {
  return path.split(' / ').at(-1) ?? path;
}

/** How a trashed item's kind reads in the table, the detail pane and the page preview. */
export function trashKindLabel(kind: 'collection' | 'entry'): string {
  return kind === 'collection' ? '收藏夹删除组' : '收藏条目';
}
