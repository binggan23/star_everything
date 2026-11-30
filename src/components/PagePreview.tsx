import type { Entry, Folder, TrashItem } from '../data/collectionRepository';
import { folderPath } from '../domain/collection';
import type { Settings } from '../domain/settings';
import { SearchIcon, TickIcon, PlusIcon, TrashIcon } from './icons';
import type { PageId } from '../app/navigation';
import { PAGE_DEFS } from '../app/navigation';
import { trashKindLabel } from '../app/entryDisplay';

/**
 * A scaled, non-interactive snapshot of each real page, drawn on a CardSwap card. The
 * canvas is a fixed 640x768 box scaled down by CSS. It follows the active theme through
 * the `.pp-*` tokens, so a card never previews a palette the app is not using.
 */
export type PagePreviewProps = {
  page: PageId;
  entries: readonly Entry[];
  folders: readonly Folder[];
  trash: readonly TrashItem[];
  settings: Pick<Settings, 'theme'>;
  selectedFolderId: string | null;
  reducedMotion?: boolean;
};

const primaryValue = (entry: Entry): string => entry.title ?? entry.url ?? entry.author ?? '';
const shownDate = (value: string): string => value.slice(0, 10);

const platformTone = (name: string | null): string =>
  name === '小红书' ? 'violet' : name === 'Bilibili' ? 'blue' : '';

function PlatformTag({ name }: { name: string | null }) {
  if (name === null) return null;
  return <span className={`pp-tag ${platformTone(name)}`}>{name}</span>;
}

function FauxTopbar({ activeIndex }: { activeIndex: number }) {
  return (
    <div className="pp-topbar">
      <span className="pp-orb" />
      <div className="pp-nav">
        {PAGE_DEFS.map((page, index) => (
          <span key={page.id} className={`pp-navitem ${index === activeIndex ? 'on' : ''}`}>
            {page.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function PageHead({
  title,
  sub,
  action,
  danger,
}: {
  title: string;
  sub: string;
  action?: string;
  danger?: boolean;
}) {
  return (
    <div className="pp-head">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {action ? (
        <span className={`pp-action ${danger ? 'danger' : 'primary'}`}>
          {danger ? (
            <TrashIcon className="pp-action-icon" />
          ) : (
            <PlusIcon className="pp-action-icon" />
          )}
          {action}
        </span>
      ) : null}
    </div>
  );
}

function FilterPreview({ entries }: { entries: readonly Entry[] }) {
  const rows = entries.slice(0, 7);
  return (
    <>
      <FauxTopbar activeIndex={1} />
      <PageHead title="筛选页" sub={`${entries.length} 条收藏`} action="新增收藏" />
      <div className="pp-search">
        <SearchIcon className="pp-action-icon" /> 搜索收藏
      </div>
      <div className="pp-table">
        <div className="pp-thead">
          <span className="pp-col-title">标题</span>
          <span>平台</span>
          <span>作者</span>
          <span>保存时间</span>
        </div>
        {rows.map((entry) => (
          <div className="pp-row" key={entry.id}>
            <span className="pp-col-title">
              <strong>{primaryValue(entry)}</strong>
              {entry.title !== null && entry.url !== null ? <small>{entry.url}</small> : null}
            </span>
            <span>
              <PlatformTag name={entry.platformLabelName} />
            </span>
            <span className="pp-muted">{entry.author ?? '—'}</span>
            <span className="pp-mono">{shownDate(entry.createdAt)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function FoldersPreview({
  folders,
  entries,
  selectedFolderId,
}: {
  folders: readonly Folder[];
  entries: readonly Entry[];
  selectedFolderId: string | null;
}) {
  const selected = selectedFolderId === null ? '' : folderPath(folders, selectedFolderId);
  const selectedDepth = selected === '' ? 0 : selected.split(' / ').length;
  const rows = entries.slice(0, 6);
  return (
    <>
      <FauxTopbar activeIndex={0} />
      <PageHead title="收藏夹页" sub={`${entries.length} 条收藏`} action="新增收藏" />
      <div className="pp-split">
        <div className="pp-tree">
          {folders
            .map((folder) => ({ id: folder.id, path: folderPath(folders, folder.id) }))
            .filter((folder) => folder.path.split(' / ').length <= selectedDepth + 1)
            .map((folder) => {
              const depth = folder.path.split(' / ').length - 1;
              const name = folder.path.split(' / ').at(-1) ?? folder.path;
              return (
                <div
                  key={folder.id}
                  className={`pp-treeitem ${folder.id === selectedFolderId ? 'on' : ''}`}
                  style={{ paddingLeft: 8 + depth * 12 }}
                >
                  {name}
                </div>
              );
            })}
        </div>
        <div className="pp-table tight">
          <div className="pp-thead">
            <span className="pp-col-title">标题</span>
            <span>平台</span>
            <span>保存时间</span>
          </div>
          {rows.map((entry) => (
            <div className="pp-row" key={entry.id}>
              <span className="pp-col-title">
                <strong>{primaryValue(entry)}</strong>
              </span>
              <span>
                <PlatformTag name={entry.platformLabelName} />
              </span>
              <span className="pp-mono">{shownDate(entry.createdAt)}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function TrashPreview({ trash }: { trash: readonly TrashItem[] }) {
  return (
    <>
      <FauxTopbar activeIndex={2} />
      <PageHead title="回收站" sub={`${trash.length} 项 · 保留 30 天`} action="清空回收站" danger />
      <div className="pp-table">
        <div className="pp-thead">
          <span className="pp-col-title">名称</span>
          <span>类型</span>
          <span>剩余</span>
        </div>
        {trash.map((item) => (
          <div className="pp-row" key={item.id}>
            <span className="pp-col-title">
              <strong>{item.label}</strong>
            </span>
            <span className="pp-muted">{trashKindLabel(item.kind)}</span>
            <span>
              <span className="pp-tag violet">{item.retentionDays} 天</span>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

function SettingsPreview({
  theme,
  reducedMotion,
}: {
  theme: Settings['theme'];
  reducedMotion: boolean;
}) {
  const activeTheme = theme === 'light' ? '浅色' : theme === 'dark' ? '深色' : '跟随系统';
  const sections: [string, string[]][] = [
    ['外观', ['主题', '面板透明度', '减少动效']],
    ['识别', ['启用元数据识别']],
    ['标签', ['平台和内容标签']],
    ['数据', ['JSON 备份']],
  ];
  const bars = 26;
  return (
    <>
      <FauxTopbar activeIndex={3} />
      <PageHead title="设置" sub="" />
      <div className="pp-settings">
        {sections.map(([title, lines]) => (
          <div className="pp-section" key={title}>
            <h2>{title}</h2>
            {lines.map((line) => (
              <div className="pp-line" key={line}>
                <span>{line}</span>
                {line === '主题' ? (
                  <span className="pp-seg">
                    <span className={activeTheme === '跟随系统' ? 'on' : ''}>跟随系统</span>
                    <span className={activeTheme === '浅色' ? 'on' : ''}>浅色</span>
                    <span className={activeTheme === '深色' ? 'on' : ''}>深色</span>
                  </span>
                ) : line === '面板透明度' ? (
                  <span className="pp-bars" aria-hidden="true">
                    {Array.from({ length: bars }, (_, index) => (
                      <i key={index} className={index < 19 ? 'on' : ''} />
                    ))}
                  </span>
                ) : line === '平台和内容标签' || line === 'JSON 备份' ? (
                  <span className="pp-btn">{line === 'JSON 备份' ? '备份预览' : '管理标签'}</span>
                ) : (
                  <span
                    className={`pp-check ${
                      (line === '减少动效' ? reducedMotion : line === '启用元数据识别') ? 'on' : ''
                    }`}
                  >
                    <TickIcon className="pp-check-icon" />
                  </span>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

export function PagePreview({
  page,
  entries,
  folders,
  trash,
  selectedFolderId,
  settings,
  reducedMotion = false,
}: PagePreviewProps) {
  return (
    <div className="pp-canvas" aria-hidden="true">
      {page === 'filter' ? <FilterPreview entries={entries} /> : null}
      {page === 'folders' ? (
        <FoldersPreview folders={folders} entries={entries} selectedFolderId={selectedFolderId} />
      ) : null}
      {page === 'trash' ? <TrashPreview trash={trash} /> : null}
      {page === 'settings' ? (
        <SettingsPreview theme={settings.theme} reducedMotion={reducedMotion} />
      ) : null}
    </div>
  );
}
