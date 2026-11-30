import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import type {
  CollectionRepository,
  ContentLabel,
  Entry,
  Folder,
  FolderDeleteMode,
  FolderErrorCode,
  PlatformLabel,
  SaveErrorCode,
  TrashItem,
} from '../data/collectionRepository';
import { collectFolderSubtree, folderPath, HOME_FOLDER_ID } from '../domain/collection';
import { formatContentLabels } from '../domain/labels';
import type { MetadataRecognizer } from '../domain/metadata';
import type { Settings } from '../domain/settings';
import { Button } from '../components/Button';
import { EdgeSurface } from '../components/EdgeSurface';
import { Orb } from '../components/Orb';
import { PagePreview } from '../components/PagePreview';
import { PlusIcon } from '../components/icons';
import CardSwap, { Card } from '../components/rb/CardSwap';
import GooeyNav from '../components/rb/GooeyNav';
import GradientWaves from '../components/rb/GradientWaves';
import { useAppearance, useLightThemeClass } from './appearance';
import { BackupPanel } from './BackupPanel';
import { ContentLabelManager } from './ContentLabelManager';
import { EntryDialog } from './EntryDialog';
import type { EntryDraft, SubmitResult } from './EntryForm';
import { FolderPanel } from './FolderPanel';
import { EntryDetail } from './EntryDetail';
import type { DetailTarget } from './EntryDetail';
import { entryColumns, newestFirst } from './entryColumns';
import { CollectionsPage } from './pages/FoldersPage';
import { FilterPage } from './pages/FilterPage';
import type { ColumnFilter, ColumnOption } from './ColumnDialog';
import type { TableSort } from './DataTable';
import { PAGE_DEFS } from './navigation';
import type { PageId } from './navigation';
import { PlatformLabelManager } from './PlatformLabelManager';
import { SettingsPage } from './pages/SettingsPage';
import { TrashPage } from './pages/TrashPage';

/** React Bits GradientWaves — the "Dusk" preset from the finalized prototype. */
const DUSK = {
  horizonColor: '#5227FF',
  waveColor: '#FF9FFC',
  crestColor: '#FFFFFF',
  speed: 0.4,
  amplitude: 2.5,
  waveScale: 0.6,
  waveRatio: 0.9,
  swell: 35,
  turbulence: 20,
  tilt: 64,
  zoom: 1,
  height: 5.5,
  fogDepth: 15,
  relief: 1,
  lightAngle: 120,
  sheen: 0,
  brightness: 1,
  opacity: 1,
  grain: 0.2,
} as const;

const NAV_COLORS = ['#ff9ffc', '#a78bfa', '#5227ff'];
const MORPH_DURATION = 560;

type Status = 'loading' | 'ready' | 'failed';
type PickerSource = 'entry' | 'workspace';
type EntryView = {
  query: string;
  filters: Record<string, string[]>;
  sort: TableSort;
};

function emptyEntryView(): EntryView {
  return { query: '', filters: {}, sort: { key: 'date', order: -1 } };
}

function emptyDraft(folderId: string): EntryDraft {
  return {
    title: '',
    url: '',
    author: '',
    platformLabelId: '',
    contentLabels: '',
    folderIds: [folderId],
  };
}

function saveErrorMessage(code: SaveErrorCode): string {
  switch (code) {
    case 'URL_OR_AUTHOR_REQUIRED':
      return '请填写网址或作者。';
    case 'ENTRY_NOT_FOUND':
      return '条目已不存在，请重新打开应用。';
  }
}

function folderErrorMessage(code: FolderErrorCode): string {
  switch (code) {
    case 'NAME_REQUIRED':
      return '请输入收藏夹名称。';
    case 'FOLDER_NOT_FOUND':
      return '收藏夹已不存在，请重新打开应用。';
    case 'INVALID_MOVE':
      return '不能移动到该收藏夹。';
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest('input, textarea, select, [contenteditable]') !== null
  );
}

const canAnimate = (element: Element | null): element is HTMLElement =>
  element instanceof HTMLElement && typeof element.animate === 'function';

export function App({
  repository,
  recognizer,
}: {
  repository: CollectionRepository;
  recognizer: MetadataRecognizer;
}) {
  const labelManagerId = useId();
  const contentLabelManagerId = useId();
  const { appearance, setAppearance } = useAppearance();
  const reduced = appearance.reducedMotion;

  const [status, setStatus] = useState<Status>('loading');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [platformLabels, setPlatformLabels] = useState<PlatformLabel[]>([]);
  const [contentLabels, setContentLabels] = useState<ContentLabel[]>([]);
  const [trashItems, setTrashItems] = useState<TrashItem[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(HOME_FOLDER_ID);
  const [entryViews, setEntryViews] = useState<{
    filter: EntryView;
    folders: EntryView;
  }>(() => ({ filter: emptyEntryView(), folders: emptyEntryView() }));
  const [managingLabels, setManagingLabels] = useState(false);
  const [managingContentLabels, setManagingContentLabels] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creatingEntry, setCreatingEntry] = useState(false);
  const [detail, setDetail] = useState<DetailTarget | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [replaceCount, setReplaceCount] = useState(0);
  const [folderMenuId, setFolderMenuId] = useState<string | null>(null);

  // ---- entry screen, page and picker ----
  const [view, setView] = useState<'entry' | 'workspace'>('entry');
  const [page, setPage] = useState<PageId>('folders');
  const [picker, setPicker] = useState<'closed' | PickerSource>('closed');
  const [frontIndex, setFrontIndex] = useState(0);
  const [pendingOrb, setPendingOrb] = useState<DOMRect | null>(null);
  const [entryFrom, setEntryFrom] = useState<DOMRect | null>(null);
  const [morphing, setMorphing] = useState(false);

  const orbRef = useRef<HTMLButtonElement>(null);
  const brandOrbRef = useRef<HTMLButtonElement>(null);
  const navSlotRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const ghostBallRef = useRef<HTMLSpanElement>(null);
  const ghostBarRef = useRef<HTMLSpanElement>(null);
  const deckRef = useRef<{ next: () => void; prev: () => void }>(null);
  const deckHostRef = useRef<HTMLDivElement>(null);
  const pickerDialogRef = useRef<HTMLDialogElement>(null);
  const pickerReturnFocus = useRef<HTMLElement | null>(null);
  const entryOrbRect = useRef<DOMRect | null>(null);

  const theme = settings?.theme ?? 'system';
  const light = useLightThemeClass(theme);

  // ---- data ----
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        await repository.init();
        const [
          nextEntries,
          nextFolders,
          nextPlatformLabels,
          nextContentLabels,
          nextTrashItems,
          nextSettings,
        ] = await Promise.all([
          repository.listEntries(),
          repository.listFolders(),
          repository.listPlatformLabels(),
          repository.listContentLabels(),
          repository.listTrash(),
          repository.getSettings(),
        ]);
        if (cancelled) return;
        setEntries(nextEntries);
        setFolders(nextFolders);
        setPlatformLabels(nextPlatformLabels);
        setContentLabels(nextContentLabels);
        setTrashItems(nextTrashItems);
        setSettings(nextSettings);
        setEntryViews((current) => {
          const prune = (view: EntryView): EntryView => ({
            ...view,
            filters: {
              platform: (view.filters.platform ?? []).filter((id) =>
                nextPlatformLabels.some((label) => label.id === id),
              ),
              labels: (view.filters.labels ?? []).filter((name) =>
                nextContentLabels.some((label) => label.name.toLowerCase() === name.toLowerCase()),
              ),
              folders: (view.filters.folders ?? []).filter((id) =>
                nextFolders.some((folder) => folder.id === id),
              ),
            },
          });
          return { filter: prune(current.filter), folders: prune(current.folders) };
        });
        setStatus('ready');
      } catch {
        if (!cancelled) setStatus('failed');
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [repository, selectedFolderId, page, reloadKey]);

  useEffect(() => {
    let cancelled = false;
    const refresh = window.setInterval(
      () => {
        if (!cancelled) setReloadKey((key) => key + 1);
      },
      60 * 60 * 1000,
    );
    return () => {
      cancelled = true;
      window.clearInterval(refresh);
    };
  }, []);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  // ---- row detail: a sibling pane, focus returns to the row that opened it ----
  const detailOrigin = useRef<HTMLElement | null>(null);
  const detailReturnPending = useRef(false);

  useEffect(() => {
    if (detail !== null || !detailReturnPending.current) return;
    detailReturnPending.current = false;
    const back = detailOrigin.current;
    detailOrigin.current = null;
    if (back !== null && back.isConnected) back.focus();
  }, [detail]);

  const openDetail = useCallback((entry: Entry, origin: HTMLElement, viaKeyboard = false) => {
    detailOrigin.current = origin;
    setDetail({ kind: 'entry', entry, viaKeyboard });
  }, []);

  const closeDetail = useCallback(() => {
    detailReturnPending.current = true;
    setDetail(null);
  }, []);

  // ---- picker: open, close, and hand focus back to where it was ----
  const returnFocusPending = useRef(false);

  useEffect(() => {
    if (picker !== 'closed' || !returnFocusPending.current) return;
    returnFocusPending.current = false;
    const back = pickerReturnFocus.current;
    pickerReturnFocus.current = null;
    if (back !== null && back.isConnected) back.focus();
  }, [picker]);

  const openPicker = useCallback((source: PickerSource) => {
    if (source === 'entry') {
      entryOrbRect.current = orbRef.current?.getBoundingClientRect() ?? null;
    } else {
      const active = document.activeElement;
      pickerReturnFocus.current =
        active instanceof HTMLElement && active !== document.body ? active : null;
      returnFocusPending.current = true;
    }
    setPicker(source);
  }, []);

  const closePicker = useCallback(() => {
    setPicker('closed');
    if (pickerReturnFocus.current !== null) returnFocusPending.current = true;
  }, []);

  const enterPage = useCallback(
    (id: PageId) => {
      const rect = entryOrbRect.current;
      entryOrbRect.current = null;
      setPicker('closed');
      setView('workspace');
      setPage(id);
      if (rect !== null) {
        setPendingOrb(rect);
        setMorphing(!reduced);
      }
    },
    [reduced],
  );

  const returnToEntry = useCallback(() => {
    if (!reduced) setEntryFrom(brandOrbRef.current?.getBoundingClientRect() ?? null);
    setPicker('closed');
    setPage('folders');
    setView('entry');
  }, [reduced]);

  // The picker is a real modal where the platform supports it.
  useEffect(() => {
    const dialog = pickerDialogRef.current;
    if (dialog === null) return;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    deckHostRef.current?.focus();
  }, [picker]);

  // Ball → horizontal navigation: one continuous move, skipped under reduced motion.
  useLayoutEffect(() => {
    if (view !== 'workspace' || pendingOrb === null) return undefined;
    const frame = requestAnimationFrame(() => {
      const ghost = ghostRef.current;
      const ball = ghostBallRef.current;
      const bar = ghostBarRef.current;
      const nav = navSlotRef.current;
      setPendingOrb(null);
      if (reduced || !canAnimate(ghost) || nav === null) {
        setMorphing(false);
        return;
      }
      const from = pendingOrb;
      const to = nav.getBoundingClientRect();
      if (to.width === 0) {
        setMorphing(false);
        return;
      }
      Object.assign(ghost.style, {
        left: `${from.left}px`,
        top: `${from.top}px`,
        width: `${from.width}px`,
        height: `${from.height}px`,
        display: 'block',
      });
      const options = {
        duration: MORPH_DURATION,
        easing: 'cubic-bezier(0.34, 0.74, 0.12, 1)',
        fill: 'both',
      } as const;
      const move = ghost.animate(
        [
          {
            left: `${from.left}px`,
            top: `${from.top}px`,
            width: `${from.width}px`,
            height: `${from.height}px`,
            borderRadius: '50%',
          },
          {
            left: `${to.left}px`,
            top: `${to.top}px`,
            width: `${to.width}px`,
            height: `${to.height}px`,
            borderRadius: '13px',
          },
        ],
        options,
      );
      ball?.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: MORPH_DURATION * 0.62,
        delay: MORPH_DURATION * 0.14,
        fill: 'both',
        easing: 'ease-in',
      });
      bar?.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: MORPH_DURATION * 0.5,
        delay: MORPH_DURATION * 0.36,
        fill: 'both',
        easing: 'ease-out',
      });
      move.finished
        .catch(() => undefined)
        .then(() => {
          ghost.style.display = 'none';
          setMorphing(false);
        });
    });
    return () => cancelAnimationFrame(frame);
  }, [view, pendingOrb, reduced]);

  // Returning to the entry screen: the mini ball flies from the corner to the centre.
  useLayoutEffect(() => {
    if (view !== 'entry' || entryFrom === null) return;
    const orb = orbRef.current;
    const from = entryFrom;
    setEntryFrom(null);
    if (!orb || !canAnimate(orb)) return;
    const to = orb.getBoundingClientRect();
    if (to.width === 0) return;
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    const scale = from.width / to.width;
    orb.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0.2 },
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      ],
      { duration: 640, easing: 'cubic-bezier(0.22, 0.72, 0.16, 1)' },
    );
  }, [view, entryFrom]);

  // Ctrl/⌘+K opens the same picker from any workspace page; never while typing.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      if (view !== 'workspace' || picker !== 'closed') return;
      if (document.querySelector('dialog[open]') !== null) return;
      event.preventDefault();
      openPicker('workspace');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, picker, openPicker]);

  const onPickerKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closePicker();
      return;
    }
    if (isTypingTarget(event.target) || (event.target as Element).closest('button') !== null)
      return;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        deckRef.current?.next();
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        deckRef.current?.prev();
        break;
      case 'Enter': {
        const target = PAGE_DEFS[frontIndex];
        if (target !== undefined) {
          event.preventDefault();
          enterPage(target.id);
        }
        break;
      }
      default:
        break;
    }
  };

  // ---- entry CRUD ----
  const saveEntry = useCallback(
    async (draft: EntryDraft): Promise<SubmitResult> => {
      const result =
        editingId === null
          ? await repository.createEntry(draft)
          : await repository.updateEntry(editingId, draft);

      if (!result.ok) {
        return { saved: false, error: saveErrorMessage(result.error) };
      }

      setEditingId(null);
      if (page !== 'filter') setCreatingEntry(false);
      reload();
      return { saved: true };
    },
    [repository, editingId, reload, page],
  );

  const createFolder = useCallback(
    async (folderId: string, name: string): Promise<string | null> => {
      const result = await repository.createFolder(name, folderId);
      if (!result.ok) return folderErrorMessage(result.error);
      setSelectedFolderId(folderId);
      reload();
      return null;
    },
    [repository, reload],
  );

  const renameFolder = useCallback(
    async (folderId: string, name: string): Promise<string | null> => {
      const result = await repository.renameFolder(folderId, name);
      if (!result.ok) return folderErrorMessage(result.error);

      reload();
      return null;
    },
    [repository, reload],
  );

  const moveFolder = useCallback(
    async (folderId: string, parentId: string): Promise<string | null> => {
      const result = await repository.moveFolder(folderId, parentId);
      if (!result.ok) return folderErrorMessage(result.error);

      reload();
      return null;
    },
    [repository, reload],
  );

  const createPlatformLabel = useCallback(
    async (name: string) => {
      const result = await repository.createPlatformLabel(name);
      if (result.ok) reload();
      return result;
    },
    [repository, reload],
  );

  const renamePlatformLabel = useCallback(
    async (id: string, name: string) => {
      const result = await repository.renamePlatformLabel(id, name);
      if (result.ok) reload();
      return result;
    },
    [repository, reload],
  );

  const renameContentLabel = useCallback(
    async (id: string, name: string) => {
      const result = await repository.renameContentLabel(id, name);
      if (result.ok) reload();
      return result;
    },
    [repository, reload],
  );

  const deleteContentLabel = useCallback(
    async (id: string) => {
      const result = await repository.deleteContentLabel(id);
      if (result.ok) reload();
      return result;
    },
    [repository, reload],
  );

  const deleteFolder = useCallback(
    async (folderId: string, mode: FolderDeleteMode): Promise<string | null> => {
      if (folderId === HOME_FOLDER_ID) return folderErrorMessage('INVALID_MOVE');
      try {
        await repository.deleteFolder(folderId, mode);
        const removed = collectFolderSubtree(folders, [folderId]);
        if (selectedFolderId !== null && removed.has(selectedFolderId))
          setSelectedFolderId(HOME_FOLDER_ID);
        setEditingId(null);
        reload();
        return null;
      } catch {
        return '无法删除收藏夹，请重试。';
      }
    },
    [repository, selectedFolderId, folders, reload],
  );

  const deletePlatformLabel = useCallback(
    async (id: string) => {
      await repository.deletePlatformLabel(id);
      reload();
    },
    [repository, reload],
  );

  const deleteEntry = useCallback(
    async (id: string) => {
      await repository.deleteEntry(id);
      if (editingId === id) setEditingId(null);
      setDetail(null);
      reload();
    },
    [repository, editingId, reload],
  );

  const restoreTrashItem = useCallback(
    async (id: string) => {
      await repository.restoreTrash(id);
      reload();
    },
    [repository, reload],
  );

  const purgeTrashItem = useCallback(
    async (id: string) => {
      await repository.purgeTrash(id);
      reload();
    },
    [repository, reload],
  );

  const clearTrash = useCallback(async () => {
    await repository.clearTrash();
    reload();
  }, [repository, reload]);

  // ---- derived ----
  const selectedFolder = folders.find((folder) => folder.id === selectedFolderId);
  const editingEntry = entries.find((entry) => entry.id === editingId) ?? null;
  const pathsByFolder = new Map(
    folders.map((folder) => [folder.id, folderPath(folders, folder.id)]),
  );
  const allColumnOptions: Record<string, ColumnOption[]> = {
    platform: platformLabels.map((label) => ({ value: label.id, label: label.name })),
    labels: contentLabels.map((label) => ({ value: label.name, label: `#${label.name}` })),
    folders: folders.map((folder) => ({ value: folder.id, label: folderPath(folders, folder.id) })),
  };
  const entryPage = page === 'filter' ? 'filter' : 'folders';
  const { query: searchQuery, filters, sort } = entryViews[entryPage];
  const setSearchQuery = (query: string) =>
    setEntryViews((current) => ({
      ...current,
      [entryPage]: { ...current[entryPage], query },
    }));
  const setFilters = (update: (current: Record<string, string[]>) => Record<string, string[]>) =>
    setEntryViews((current) => ({
      ...current,
      [entryPage]: {
        ...current[entryPage],
        filters: update(current[entryPage].filters),
      },
    }));
  const columns = entryColumns(folders);
  const query = searchQuery.trim().toLocaleLowerCase();
  const collator = new Intl.Collator('zh', { numeric: true, sensitivity: 'base' });
  const visibleEntries = entries
    .filter((entry) => {
      const paths = entry.folderIds.map((id) => pathsByFolder.get(id) ?? '');
      const searchable = [
        entry.title ?? '',
        entry.url ?? '',
        entry.author ?? '',
        entry.platformLabelName ?? '',
        ...entry.contentLabels,
        ...paths,
      ]
        .join(' ')
        .toLocaleLowerCase();
      if (query && !searchable.includes(query)) return false;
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
    .sort((left, right) => {
      const column = columns.find((candidate) => candidate.key === sort.key) ?? columns[5]!;
      const direction = sort.order;
      return (
        direction *
        collator.compare(String(column.accessor(left) ?? ''), String(column.accessor(right) ?? ''))
      );
    });
  const searchActive = query !== '' || Object.values(filters).some((values) => values.length > 0);
  const isCollectionPage = page === 'folders' || page === 'filter';
  const heading =
    page === 'filter'
      ? '筛选页'
      : page === 'trash'
        ? '回收站'
        : page === 'settings'
          ? '设置'
          : selectedFolder === undefined
            ? '收藏夹页'
            : folderPath(folders, selectedFolder.id);
  const folderScoped = page === 'folders' && selectedFolder !== undefined;
  const emptyMessage =
    entries.length === 0 && !searchActive && !folderScoped
      ? '还没有收藏条目。'
      : searchActive
        ? '没有匹配结果。'
        : '没有符合条件的条目。';
  const applyColumn = (key: string, value: ColumnFilter) => {
    setEntryViews((current) => ({
      ...current,
      [entryPage]: {
        ...current[entryPage],
        filters: { ...current[entryPage].filters, [key]: value.values },
        sort: value.sort ?? { key: 'date', order: -1 },
      },
    }));
  };
  const removeFilter = (key: string, value: string) =>
    setFilters((current) => ({
      ...current,
      [key]: (current[key] ?? []).filter((item) => item !== value),
    }));

  const labelManagerToggle = (
    <Button
      type="button"
      className="secondary label-manager-toggle"
      aria-expanded={managingLabels}
      aria-controls={labelManagerId}
      onClick={() => setManagingLabels((current) => !current)}
      reducedMotion={reduced}
    >
      管理平台标签
    </Button>
  );
  const labelManager = managingLabels && (
    <div id={labelManagerId}>
      <PlatformLabelManager
        labels={platformLabels}
        onCreate={createPlatformLabel}
        onRename={renamePlatformLabel}
        onDelete={deletePlatformLabel}
      />
    </div>
  );
  const contentLabelManagerToggle = (
    <Button
      type="button"
      className="secondary label-manager-toggle"
      aria-expanded={managingContentLabels}
      aria-controls={contentLabelManagerId}
      onClick={() => setManagingContentLabels((current) => !current)}
      reducedMotion={reduced}
    >
      管理内容标签
    </Button>
  );
  const contentLabelManager = managingContentLabels && (
    <div id={contentLabelManagerId}>
      <ContentLabelManager
        labels={contentLabels}
        onRename={renameContentLabel}
        onDelete={deleteContentLabel}
      />
    </div>
  );

  const detailSide: 'left' | 'right' = page === 'folders' ? 'right' : 'left';
  const detailNode = detail !== null && (
    <EntryDetail
      target={detail}
      side={detailSide}
      folders={folders}
      reducedMotion={reduced}
      onClose={closeDetail}
      onEdit={(id) => {
        setDetail(null);
        setEditingId(id);
      }}
      onDiscard={(id) => void deleteEntry(id)}
    />
  );

  const folderFooter = selectedFolder !== undefined && (
    <div className="tree-footer">
      <FolderPanel
        key={selectedFolder.id}
        folders={folders}
        folder={selectedFolder}
        entries={entries}
        onCreate={createFolder}
        onRename={renameFolder}
        onMove={moveFolder}
        onDelete={deleteFolder}
        reducedMotion={reduced}
        requestFolderId={folderMenuId}
        onRequestHandled={() => setFolderMenuId(null)}
      />
    </div>
  );

  // The shared create/edit dialog owns the form on every page.
  const entryDialogOpen = creatingEntry || editingEntry !== null;
  const entryDialogInitial =
    editingEntry === null
      ? emptyDraft(page === 'folders' ? (selectedFolderId ?? HOME_FOLDER_ID) : HOME_FOLDER_ID)
      : {
          title: editingEntry.title ?? '',
          url: editingEntry.url ?? '',
          author: editingEntry.author ?? '',
          platformLabelId: editingEntry.platformLabelId ?? '',
          contentLabels: formatContentLabels(editingEntry.contentLabels),
          folderIds: editingEntry.folderIds,
        };
  const entryDialog = (
    <EntryDialog
      open={entryDialogOpen}
      initial={entryDialogInitial}
      folders={folders}
      platformLabels={platformLabels}
      recognizer={settings?.recognizeMetadata === true ? recognizer : null}
      editing={editingEntry !== null}
      onSubmit={saveEntry}
      onClose={() => {
        setCreatingEntry(false);
        setEditingId(null);
      }}
    />
  );
  const labelManagers = (
    <>
      {labelManagerToggle}
      {contentLabelManagerToggle}
      {labelManager}
      {contentLabelManager}
    </>
  );

  const filterBody = (
    <FilterPage
      entries={entries}
      rows={visibleEntries}
      folders={folders}
      columns={entryColumns(folders)}
      options={allColumnOptions}
      filters={filters}
      sort={sort}
      query={searchQuery}
      detail={detail}
      reducedMotion={reduced}
      empty={emptyMessage}
      onSearch={setSearchQuery}
      onApplyColumn={applyColumn}
      onRemoveFilter={removeFilter}
      onClearFilters={() => {
        setSearchQuery('');
        setFilters(() => ({}));
      }}
      onActivateEntry={openDetail}
      onCloseDetail={closeDetail}
      onEdit={(id) => {
        setDetail(null);
        setEditingId(id);
      }}
      onDiscard={(id) => void deleteEntry(id)}
    />
  );

  const collectionsBody =
    selectedFolder === undefined ? null : (
      <>
        <CollectionsPage
          folders={folders}
          entries={entries}
          visibleEntries={visibleEntries}
          selectedFolderId={selectedFolder.id}
          onSelectFolder={(folderId) => {
            setSelectedFolderId(folderId);
            setEditingId(null);
            setDetail(null);
          }}
          onMenuFolder={(folderId, origin) => {
            setFolderMenuId(folderId);
            // Keep the row selection unchanged; FolderPanel captures this invoker before opening.
            origin.focus();
          }}
          treeFooter={folderFooter}
          onActivateEntry={openDetail}
          empty={emptyMessage}
          detailSide="right"
          detail={detailNode}
          reducedMotion={reduced}
          filters={filters}
          sort={sort}
          query={searchQuery}
          onSearch={setSearchQuery}
          onRemoveFilter={removeFilter}
          onClearFilters={() => {
            setSearchQuery('');
            setFilters(() => ({}));
          }}
          columnOptions={allColumnOptions}
          onApplyColumn={applyColumn}
        />
      </>
    );

  const settingsLabelSection = (
    <EdgeSurface
      as="section"
      className="setting-section"
      aria-labelledby="settings-labels-heading"
      reducedMotion={reduced}
    >
      <h2 id="settings-labels-heading">标签</h2>
      <div className="setting-line settings-options">
        {labelManagerToggle}
        {contentLabelManagerToggle}
      </div>
      {labelManager}
      {contentLabelManager}
    </EdgeSurface>
  );

  const pageBody =
    status === 'loading' ? (
      <p className="status" role="status">
        加载中…
      </p>
    ) : status === 'failed' || settings === null ? (
      <p className="status" role="alert">
        无法读取本地数据，请重新打开应用。
      </p>
    ) : page === 'settings' ? (
      <SettingsPage
        settings={settings}
        appearance={appearance}
        revision={replaceCount}
        onAppearanceChange={setAppearance}
        onThemeChange={(next) => {
          const previous = settings;
          setSettings((current) => (current === null ? current : { ...current, theme: next }));
          // The theme applies at once; persistence is best-effort, so a storage failure
          // never reverts the palette the user is already looking at.
          repository.saveSettings({ ...previous, theme: next }).catch(() => {
            setSettings((current) =>
              current === null ? current : { ...current, theme: previous.theme },
            );
          });
        }}
        onSave={async (next) => {
          await repository.saveSettings(next);
          setSettings(next);
        }}
        onOpenTrash={() => setPage('trash')}
        trashCount={trashItems.length}
      >
        {settingsLabelSection}
        <BackupPanel
          reducedMotion={reduced}
          onExport={repository.exportBackup}
          onImport={async (backup, mode) => {
            await repository.importBackup(backup, mode);
            if (mode === 'replace') {
              setSettings(backup.settings);
              setReplaceCount((count) => count + 1);
              setEntryViews({ filter: emptyEntryView(), folders: emptyEntryView() });
            }
            reload();
          }}
        />
      </SettingsPage>
    ) : page === 'trash' ? (
      <TrashPage
        reducedMotion={reduced}
        items={trashItems}
        onRestore={(id) => void restoreTrashItem(id)}
        onPurge={(id) => void purgeTrashItem(id)}
        onClearAll={() => void clearTrash()}
      />
    ) : page === 'folders' ? (
      collectionsBody
    ) : (
      filterBody
    );

  const pageIndex = PAGE_DEFS.findIndex((definition) => definition.id === page);

  return (
    <>
      <div className="bg-waves" aria-hidden="true">
        <GradientWaves
          {...DUSK}
          lightMode={light}
          paused={reduced}
          mouseInteraction={!reduced}
          reducedMotion={reduced}
        />
      </div>
      <div className="bg-veil" aria-hidden="true" />

      {view === 'entry' ? (
        <section className="entry" aria-labelledby="brand">
          <div className="entry-center">
            <h1 id="brand" className="brand-lockup">
              Star Everything
            </h1>
            <button
              ref={orbRef}
              className={`orb-hit${picker === 'entry' ? ' opening' : ''}`}
              onClick={() => openPicker('entry')}
              aria-label="打开页面切换器"
            >
              <Orb interactive={!reduced} paused={reduced} reducedMotion={reduced} />
            </button>
          </div>
        </section>
      ) : (
        <div className="workspace" data-morphing={morphing ? 'true' : undefined}>
          <div className="topbar">
            <button
              ref={brandOrbRef}
              className="brand-orb"
              onClick={returnToEntry}
              aria-label="回到启动球"
              title="回到启动球"
            >
              <Orb variant="mini" interactive={!reduced} paused={reduced} reducedMotion={reduced} />
            </button>
            <div className="nav-slot" ref={navSlotRef}>
              <GooeyNav
                items={PAGE_DEFS.map((definition) => ({ label: definition.label }))}
                label="页面导航"
                activeIndex={pageIndex < 0 ? 0 : pageIndex}
                theme={light ? 'light' : 'dark'}
                color={light ? '#7c5cff' : undefined}
                activeTextColor={light ? '#ffffff' : undefined}
                size="md"
                frame
                particleCount={15}
                spread={56}
                animationTime={600}
                timeVariance={300}
                gooeyness={0.5}
                wobble={0.5}
                hoverEffect
                colors={NAV_COLORS}
                reducedMotion={reduced}
                onChange={(index) => {
                  const next = PAGE_DEFS[index];
                  if (next !== undefined) {
                    setPage(next.id);
                    setEditingId(null);
                    setCreatingEntry(false);
                  }
                }}
              />
            </div>
          </div>

          <main className="main">
            <div className="page-head">
              <div>
                <h1>{heading}</h1>
                {isCollectionPage && <p className="sub">{`${visibleEntries.length} 条收藏`}</p>}
                {page === 'trash' && (
                  <p className="sub">{`${trashItems.length} 项 · 保留 30 天`}</p>
                )}
              </div>
              <div className="head-actions">
                {page === 'folders' && (
                  <Button
                    tone="primary"
                    onClick={() => {
                      setDetail(null);
                      setEditingId(null);
                      setCreatingEntry(true);
                    }}
                    reducedMotion={reduced}
                  >
                    <PlusIcon className="icon" />
                    新增收藏
                  </Button>
                )}
                {page === 'filter' && (
                  <Button
                    tone="primary"
                    onClick={() => {
                      setDetail(null);
                      setEditingId(null);
                      setCreatingEntry(true);
                    }}
                    reducedMotion={reduced}
                  >
                    <PlusIcon className="icon" />
                    新增收藏
                  </Button>
                )}
              </div>
            </div>
            <div className="page-body">{pageBody}</div>
          </main>
        </div>
      )}

      {entryDialog}

      {picker !== 'closed' && (
        <dialog
          ref={pickerDialogRef}
          className="picker-box"
          aria-label="选择页面"
          onCancel={(event) => {
            event.preventDefault();
            closePicker();
          }}
          onClose={closePicker}
        >
          <div className="picker-deck" ref={deckHostRef} tabIndex={-1} onKeyDown={onPickerKeyDown}>
            <CardSwap
              ref={deckRef}
              ariaLabel="页面切换器"
              width={440}
              height={300}
              cardDistance={78}
              verticalDistance={22}
              depth={58}
              skewAmount={8}
              delay={4200}
              autoplay={!reduced}
              intro={!reduced}
              pauseOnHover
              reducedMotion={reduced}
              theme={light ? 'light' : 'dark'}
              onChange={(index) => setFrontIndex(index)}
              onCardClick={(index) => {
                if (index === frontIndex) {
                  const target = PAGE_DEFS[index];
                  if (target !== undefined) enterPage(target.id);
                }
              }}
            >
              {PAGE_DEFS.map((definition) => (
                <Card key={definition.id} role="group" aria-label={definition.label}>
                  <div className="deck-card">
                    <PagePreview
                      page={definition.id}
                      entries={entries}
                      folders={folders}
                      trash={trashItems}
                      settings={{ theme }}
                      reducedMotion={reduced}
                      selectedFolderId={selectedFolderId}
                    />
                  </div>
                </Card>
              ))}
            </CardSwap>
          </div>
        </dialog>
      )}

      <div className="morph-ghost" ref={ghostRef} style={{ display: 'none' }} aria-hidden="true">
        <span className="g-ball" ref={ghostBallRef} />
        <span className="g-bar" ref={ghostBarRef} />
      </div>
    </>
  );
}
