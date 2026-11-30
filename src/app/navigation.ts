export const PAGE_DEFS = [
  { id: 'folders', label: '收藏夹页' },
  { id: 'filter', label: '筛选页' },
  { id: 'trash', label: '回收站' },
  { id: 'settings', label: '设置' },
] as const;

export type PageId = (typeof PAGE_DEFS)[number]['id'];

export function pageLabel(id: PageId): string {
  return PAGE_DEFS.find((page) => page.id === id)?.label ?? '';
}
