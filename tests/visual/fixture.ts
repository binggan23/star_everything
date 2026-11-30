import type {
  CollectionRepository,
  ContentLabel,
  ContentLabelResult,
  Entry,
  EntryDraft,
  EntryQuery,
  Folder,
  FolderDeleteMode,
  FolderResult,
  LabelResult,
  PlatformLabel,
  SaveResult,
  TrashItem,
} from '../../src/data/collectionRepository';
import {
  collectFolderSubtree,
  HOME_FOLDER_ID,
  HOME_FOLDER_NAME,
} from '../../src/domain/collection';
import type { Settings } from '../../src/domain/settings';

/**
 * A deterministic, read-only `CollectionRepository` for the visual harness. It mirrors
 * `prototype/src/data.js` exactly — the same 8 folders, 7 entries, 4 platform labels,
 * 6 content labels and 3 trash items with the same dates — so a CardSwap preview or a
 * table row renders the same values on both sides of the comparison.
 *
 * Test-only: `src/main.tsx` never imports this, and `npm run build` never sees it.
 */

const FOLDERS = [
  HOME_FOLDER_NAME,
  'Home / 灵感',
  'Home / 灵感 / 产品设计',
  'Home / 灵感 / 视觉研究',
  'Home / 工作',
  'Home / 工作 / 阅读清单',
  'Home / 生活',
  'Home / 生活 / 去看看',
] as const;

export const PLATFORM_NAMES = ['网页', 'Bilibili', '小红书', '抖音'] as const;
export const CONTENT_LABEL_NAMES = ['设计', '排版', '产品', '色彩', '生活', '方法'] as const;

/**
 * The root collection must carry the app's seeded id — `HOME_FOLDER_ID` is `'home'`, not a
 * generated id — otherwise the initial selection points at a folder that does not exist
 * and every page body renders empty. All other folders keep their stable `folder-N` ids.
 */
const folderId = (index: number): string => (index === 0 ? HOME_FOLDER_ID : `folder-${index}`);

const folders: Folder[] = FOLDERS.map((path, index) => {
  const parts = path.split(' / ');
  const parent = parts.length === 1 ? null : parts.slice(0, -1).join(' / ');
  const parentIndex = parent === null ? -1 : FOLDERS.indexOf(parent as (typeof FOLDERS)[number]);
  return {
    id: folderId(index),
    name: parts[parts.length - 1] ?? path,
    parentId: parentIndex === -1 ? null : folderId(parentIndex),
  };
});

const platformLabels: PlatformLabel[] = PLATFORM_NAMES.map((name, index) => ({
  id: `platform-${index}`,
  name,
}));

const contentLabels: ContentLabel[] = CONTENT_LABEL_NAMES.map((name, index) => ({
  id: `content-${index}`,
  name,
}));

type FixtureRow = {
  title: string;
  url: string;
  author: string;
  platform: (typeof PLATFORM_NAMES)[number];
  tags: string[];
  folders: number[];
  date: string;
};

/** Rows come from `prototype/src/data.js`, in the same order and with the same dates. */
const ROWS: FixtureRow[] = [
  {
    title: 'Designing interfaces for the long run',
    url: 'https://example.com/interfaces?ref=studio',
    author: 'Mina Park',
    platform: '网页',
    tags: ['设计', '产品'],
    folders: [2, 5],
    date: '2026-06-21',
  },
  {
    title: '一份关于留白与节奏的观察',
    url: 'https://www.xiaohongshu.com/explore/demo',
    author: '白日造梦',
    platform: '小红书',
    tags: ['排版'],
    folders: [3],
    date: '2026-06-20',
  },
  {
    title: 'The shape of a useful tool',
    url: 'https://www.bilibili.com/video/demo',
    author: 'Studio North',
    platform: 'Bilibili',
    tags: ['产品'],
    folders: [5],
    date: '2026-06-19',
  },
  {
    title: '用色彩讲清复杂系统',
    url: 'https://www.douyin.com/video/demo',
    author: '林间来信',
    platform: '抖音',
    tags: ['色彩', '设计'],
    folders: [3],
    date: '2026-06-18',
  },
  {
    title: 'A tiny guide to typography',
    url: 'https://example.com/journal/typography/notes-on-spacing-and-rhythm',
    author: '',
    platform: '网页',
    tags: ['排版'],
    folders: [5],
    date: '2026-06-17',
  },
  {
    title: '周末散步路线：城市边缘',
    url: 'https://www.xiaohongshu.com/explore/walk',
    author: '慢慢走',
    platform: '小红书',
    tags: ['生活'],
    folders: [7],
    date: '2026-06-16',
  },
  {
    title: '',
    url: '',
    author: '纸上公园',
    platform: 'Bilibili',
    tags: ['方法'],
    folders: [5],
    date: '2026-06-15',
  },
];

const entries: Entry[] = ROWS.map((row, index) => {
  const platform = platformLabels.find((label) => label.name === row.platform);
  return {
    id: `entry-${index}`,
    title: row.title === '' ? null : row.title,
    url: row.url === '' ? null : row.url,
    author: row.author === '' ? null : row.author,
    platformLabelId: platform?.id ?? null,
    platformLabelName: platform?.name ?? null,
    contentLabels: row.tags,
    createdAt: `${row.date}T09:00:00.000Z`,
    updatedAt: `${row.date}T09:00:00.000Z`,
    folderIds: row.folders.map(folderId),
  };
});

const trash: TrashItem[] = [
  {
    id: 'trash-0',
    kind: 'collection',
    label: '旧版界面灵感',
    deletedAt: '2026-06-05T09:00:00.000Z',
    retentionDays: 12,
    entryCount: 0,
    folderCount: 2,
  },
  {
    id: 'trash-1',
    kind: 'entry',
    label: '日常里的设计练习',
    deletedAt: '2026-06-14T09:00:00.000Z',
    retentionDays: 21,
    entryCount: 1,
    folderCount: 0,
  },
  {
    id: 'trash-2',
    kind: 'entry',
    label: '旧项目参考',
    deletedAt: '2026-06-18T09:00:00.000Z',
    retentionDays: 25,
    entryCount: 1,
    folderCount: 0,
  },
];

// Settings are the one mutable part of the fixture: appearance scenes switch the theme
// the way a user does, and the app then reads the saved value back on the next reload.
// Everything else stays read-only so the two sides of the comparison never drift.
let settings: Settings = { theme: 'dark', recognizeMetadata: true };

const readOnly = async (): Promise<never> => {
  throw new Error('The visual fixture is read-only.');
};

export function createVisualRepository(): CollectionRepository {
  return {
    init: async () => {},

    listFolders: async () => folders.map((folder) => ({ ...folder })),

    listPlatformLabels: async () => platformLabels.map((label) => ({ ...label })),

    listContentLabels: async () => contentLabels.map((label) => ({ ...label })),

    listEntries: async (query: EntryQuery = {}) => {
      const scoped =
        query.folderIds === undefined || query.folderIds.length === 0
          ? null
          : collectFolderSubtree(folders, query.folderIds);
      const visible =
        scoped === null
          ? entries
          : entries.filter((entry) => entry.folderIds.some((id) => scoped.has(id)));
      return visible
        .slice()
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
        .map((entry) => ({ ...entry, folderIds: [...entry.folderIds] }));
    },

    listTrash: async () => trash.map((item) => ({ ...item })),

    getSettings: async () => ({ ...settings }),

    // The harness never mutates: a read-only fixture keeps the two sides comparable.
    exportBackup: readOnly,
    importBackup: readOnly,
    saveSettings: async (next: Settings) => {
      settings = { ...next };
    },
    createFolder: readOnly as (name: string, parentId: string) => Promise<FolderResult>,
    renameFolder: readOnly as (id: string, name: string) => Promise<FolderResult>,
    moveFolder: readOnly as (id: string, parentId: string) => Promise<FolderResult>,
    deleteFolder: readOnly as (id: string, mode: FolderDeleteMode) => Promise<void>,
    createPlatformLabel: readOnly as (name: string) => Promise<LabelResult>,
    renamePlatformLabel: readOnly as (id: string, name: string) => Promise<LabelResult>,
    deletePlatformLabel: readOnly as (id: string) => Promise<void>,
    renameContentLabel: readOnly as (id: string, name: string) => Promise<ContentLabelResult>,
    deleteContentLabel: readOnly as (id: string) => Promise<ContentLabelResult>,
    createEntry: readOnly as (draft: EntryDraft) => Promise<SaveResult>,
    updateEntry: readOnly as (id: string, draft: EntryDraft) => Promise<SaveResult>,
    deleteEntry: readOnly as (id: string) => Promise<void>,
    restoreTrash: readOnly as (id: string) => Promise<void>,
    purgeTrash: readOnly as (id: string) => Promise<void>,
    clearTrash: readOnly as () => Promise<void>,
  };
}
