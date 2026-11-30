import { createHash, webcrypto } from 'node:crypto';

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import { enterWorkspace } from '../test/enterWorkspace';
import { createTestRecognizer } from '../test/support/publicPageFetcher';
import { openTestRepository } from '../test/support/testRepository';
import type { OpenTestRepositoryOptions } from '../test/support/testRepository';
import { App } from './App';

const databases: ReturnType<typeof openTestRepository>[] = [];
const views: ReturnType<typeof render>[] = [];

function renderApp(database: ReturnType<typeof openTestRepository>) {
  const view = render(
    <App repository={database.repository} recognizer={createTestRecognizer().recognizer} />,
  );
  views.push(view);
  enterWorkspace();
  return { ...database, ...view };
}

function openApp(options: OpenTestRepositoryOptions = {}) {
  const database = openTestRepository(options);
  databases.push(database);
  return renderApp(database);
}

const userSetup = () => userEvent.setup();
type User = ReturnType<typeof userSetup>;

/** A row of the entry table, addressed by any of its values. */
const entryRow = (name: string) => screen.findByRole('row', { name: new RegExp(name) });

/** Opens an entry's row detail, where the edit and trash actions now live. */
async function openRowDetail(user: User, name: string) {
  const row = await entryRow(name);
  row.focus();
  await user.keyboard('{Enter}');
  return screen.findByRole('region', { name: '收藏详情' });
}

/** Opens a trash row's detail, where restore and permanent deletion now live. */
async function openTrashRowDetail(user: User, name: string) {
  await user.click(await entryRow(name));
  return screen.findByRole('region', { name: '回收站项目详情' });
}

async function openFolders(user: User) {
  await user.click(screen.getByRole('button', { name: '收藏夹页' }));
}

async function openSettings(user: User) {
  await user.click(await screen.findByRole('button', { name: '设置' }));
  await screen.findByRole('heading', { name: '设置' });
}

afterEach(() => {
  vi.restoreAllMocks();
  // Appearance preferences are machine-local; each test starts from the defaults.
  window.localStorage.clear();
  delete document.documentElement.dataset.motion;
  for (const view of views.splice(0)) view.unmount();
  const openDatabases = databases.splice(0);
  for (const database of openDatabases) database.close();
  for (const database of openDatabases) database.dispose();
});

it('keeps theme and manual metadata settings after reopening the app', async () => {
  const user = userSetup();
  const first = openApp();
  await openSettings(user);
  await user.click(screen.getByRole('radio', { name: '深色' }));
  await user.click(screen.getByRole('checkbox', { name: '启用元数据识别' }));
  await user.click(screen.getByRole('button', { name: '保存偏好' }));
  await screen.findByText('偏好已保存。');

  first.unmount();
  first.close();
  openApp({ databasePath: first.databasePath, directory: first.directory });
  await openSettings(user);
  expect(screen.getByRole('radio', { name: '深色' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: '启用元数据识别' })).not.toBeChecked();

  await user.click(screen.getByRole('button', { name: '筛选页' }));
  expect(screen.queryByRole('button', { name: '识别' })).not.toBeInTheDocument();
  await openCreateForm(user);
  await user.type(screen.getByLabelText('作者'), '手动收藏的作者');
  await user.click(screen.getByRole('button', { name: '保存收藏' }));
  expect(await entryRow('手动收藏的作者')).toBeInTheDocument();
});

function captureDownload() {
  const files: Blob[] = [];
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL(file: Blob) {
        files.push(file);
        return 'blob:backup';
      }
      static revokeObjectURL() {}
    },
  );
  const anchors: { filename: string; url: string }[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    anchors.push({ filename: this.download, url: this.href });
  });
  return { files, anchors };
}

async function createFolder(user: User, parent: string, name: string) {
  await user.click(await screen.findByRole('button', { name: parent }));
  await user.click(await screen.findByRole('button', { name: '新增收藏夹' }));
  await user.type(screen.getByLabelText('名称'), name);
  await user.click(screen.getByRole('button', { name: '创建' }));
  await screen.findByRole('button', { name });
}

it('downloads a versioned backup of settings, labels, collection hierarchy, memberships and trash', async () => {
  const user = userSetup();
  const { files, anchors } = captureDownload();
  openApp();
  await createFolder(user, 'Home', '资料');
  await createFolder(user, '资料', '设计');
  await user.click(screen.getByRole('button', { name: '筛选页' }));
  await openCreateForm(user);
  const entryDialog = screen.getByRole('dialog', { name: '新增收藏' });
  await user.click(within(entryDialog).getByRole('checkbox', { name: 'Home / 资料 / 设计' }));
  await user.selectOptions(within(entryDialog).getByLabelText('平台标签'), 'platform-bilibili');
  await user.type(within(entryDialog).getByLabelText('内容标签'), '#笔记');
  await user.type(within(entryDialog).getByLabelText('作者'), '留存作者');
  await user.click(within(entryDialog).getByRole('button', { name: '保存收藏' }));
  await entryRow('留存作者');
  await openCreateForm(user);
  await user.type(screen.getByLabelText('作者'), '已删除作者');
  await user.click(screen.getByRole('button', { name: '保存收藏' }));
  await entryRow('已删除作者');
  const toDelete = await openRowDetail(user, '已删除作者');
  await user.click(within(toDelete).getByRole('button', { name: '移入回收站' }));
  await waitFor(() => expect(screen.queryByText('已删除作者')).not.toBeInTheDocument());
  await openSettings(user);
  await user.click(screen.getByRole('radio', { name: '深色' }));
  await user.click(screen.getByRole('button', { name: '保存偏好' }));
  await screen.findByText('偏好已保存。');
  await user.click(screen.getByRole('button', { name: '导出 JSON 备份' }));
  await waitFor(() => expect(anchors[0]?.filename).toMatch(/^star-everything-.*\.json$/));
  const [file] = files;
  if (!file) throw new Error('Missing download');
  expect(file.type).toBe('application/json');
  const backup = JSON.parse(await file.text());
  const {
    entries,
    folders,
    entry_folders,
    platform_labels,
    content_labels,
    entry_content_labels,
    trash_groups,
    settings,
  } = backup.data;
  expect(backup).toMatchObject({ format: 'star-everything-backup', version: 1 });
  expect(backup.sha256).toMatch(/^[a-f0-9]{64}$/);
  expect(settings).toEqual({ theme: 'dark', recognizeMetadata: true });
  const active = entries.find((row: { author: string }) => row.author === '留存作者');
  const deleted = entries.find((row: { author: string }) => row.author === '已删除作者');
  const parent = folders.find((row: { name: string }) => row.name === '资料');
  const child = folders.find((row: { name: string }) => row.name === '设计');
  expect(child.parent_id).toBe(parent.id);
  expect(entry_folders).toEqual(
    expect.arrayContaining([
      { entry_id: active.id, folder_id: 'home' },
      { entry_id: active.id, folder_id: child.id },
    ]),
  );
  expect(platform_labels).toContainEqual(
    expect.objectContaining({ id: active.platform_label_id, name: 'Bilibili' }),
  );
  expect(content_labels).toContainEqual(expect.objectContaining({ name: '笔记' }));
  expect(entry_content_labels).toContainEqual({
    entry_id: active.id,
    label_id: content_labels[0].id,
  });
  expect(trash_groups).toContainEqual(
    expect.objectContaining({ id: deleted.trash_group_id, kind: 'entry', label: '已删除作者' }),
  );
});

/**
 * The collections page opens its create form from the page head; 筛选页 keeps it mounted,
 * so the action only runs when the form is not already on screen.
 */
async function openCreateForm(user: User) {
  if (document.querySelector('dialog.entry-dialog[open]') !== null) return;
  await user.click(screen.getByRole('button', { name: '新增收藏' }));
  await screen.findByRole('dialog', { name: '新增收藏' });
}

async function addAuthor(user: User, author: string, url?: string, label?: string) {
  await openCreateForm(user);
  if (url !== undefined) await user.type(screen.getByLabelText('网址'), url);
  if (label !== undefined) await user.type(screen.getByLabelText('内容标签'), label);
  await user.type(screen.getByLabelText('作者'), author);
  await user.click(screen.getByRole('button', { name: '保存收藏' }));
  await entryRow(author);
}

async function download(user: User, captured: ReturnType<typeof captureDownload>) {
  await openSettings(user);
  const next = captured.anchors.length;
  await user.click(screen.getByRole('button', { name: '导出 JSON 备份' }));
  await waitFor(() => expect(captured.anchors[next]?.filename).toMatch(/\.json$/));
  const blob = captured.files[next];
  const anchor = captured.anchors[next];
  if (!blob || !anchor) throw new Error('Missing download');
  return new File([blob], anchor.filename, { type: 'application/json' });
}

it('merges a repeated backup by stable ID and keeps independently saved entries with the same URL', async () => {
  const user = userSetup();
  const captured = captureDownload();
  const url = 'https://example.com/video';
  const source = openApp();
  await screen.findByRole('heading', { name: 'Home' });
  await addAuthor(user, '来自备份', url, '#Note');
  const file = await download(user, captured);
  source.unmount();

  openApp();
  await screen.findByRole('heading', { name: 'Home' });
  await addAuthor(user, '本地保存', url, '#note');
  for (const edited of [false, true]) {
    await openSettings(user);
    await user.upload(screen.getByLabelText('备份文件'), file);
    await user.click(screen.getByRole('button', { name: '合并导入' }));
    await screen.findByText('备份已合并。');
    await user.click(screen.getByRole('button', { name: '筛选页' }));
    const author = edited ? '本地修改' : '来自备份';
    expect(await entryRow(author)).toBeInTheDocument();
    const table = screen.getByRole('table', { name: '收藏条目' });
    expect(within(table).getAllByRole('row')).toHaveLength(3); // header + both entries
    expect(within(table).getByText('本地保存')).toBeInTheDocument();
    expect(within(table).getByText('note')).toBeInTheDocument();
    expect(within(table).getByText('Note')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '内容标签列排序与筛选' }));
    const filters = await screen.findByRole('dialog', { name: '内容标签' });
    expect(within(filters).getAllByRole('checkbox', { name: '#note' })).toHaveLength(1);
    expect(within(filters).getAllByRole('checkbox', { name: '#Note' })).toHaveLength(1);
    await user.click(within(filters).getByRole('button', { name: '取消' }));
    await openSettings(user);
    const contentToggle = screen.getByRole('button', { name: '管理内容标签' });
    if (contentToggle.getAttribute('aria-expanded') !== 'true') await user.click(contentToggle);
    const contentManager = screen.getByRole('region', { name: '内容标签管理' });
    expect(within(contentManager).getAllByText('#Note')).toHaveLength(1);
    expect(within(contentManager).getAllByText('#note')).toHaveLength(1);
    // #Note and #note are separate records, one for each stable ID.
    await user.click(screen.getByRole('button', { name: '筛选页' }));
    if (!edited) {
      const detail = await openRowDetail(user, '来自备份');
      await user.click(within(detail).getByRole('button', { name: '编辑' }));
      await user.clear(screen.getByLabelText('作者'));
      await user.type(screen.getByLabelText('作者'), '本地修改');
      await user.click(screen.getByRole('button', { name: '保存修改' }));
      await screen.findByText('本地修改');
    }
  }
});

it('rejects backups with broken references even when their checksum matches', async () => {
  const user = userSetup();
  const captured = captureDownload();
  openApp();
  await screen.findByRole('heading', { name: 'Home' });
  await addAuthor(user, '仍然保留');
  const original = await download(user, captured);
  const backup = JSON.parse(await original.text());
  backup.data.entry_folders[0].folder_id = 'missing-folder';
  backup.sha256 = createHash('sha256').update(JSON.stringify(backup.data)).digest('hex');
  const damaged = new File([JSON.stringify(backup)], 'damaged.json', { type: 'application/json' });

  await user.upload(screen.getByLabelText('备份文件'), damaged);
  await user.click(screen.getByRole('button', { name: '合并导入' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('备份数据不完整或已损坏。');
  const after = await download(user, captured);
  expect(await after.text()).toBe(await original.text());
});

it('replaces the entire local state only after confirmation and restores a deleted collection group', async () => {
  const user = userSetup();
  const captured = captureDownload();
  const clock = () => new Date('2026-07-10T12:00:00Z');
  const source = openApp({ now: clock });
  await createFolder(user, 'Home', '原收藏夹');
  await createFolder(user, '原收藏夹', '原子收藏夹');
  await user.click(screen.getByRole('button', { name: '筛选页' }));
  await openCreateForm(user);
  const entryDialog = screen.getByRole('dialog', { name: '新增收藏' });
  await user.click(
    within(entryDialog).getByRole('checkbox', { name: 'Home / 原收藏夹 / 原子收藏夹' }),
  );
  await user.selectOptions(within(entryDialog).getByLabelText('平台标签'), '小红书');
  await user.type(within(entryDialog).getByLabelText('内容标签'), '#可恢复');
  await user.type(within(entryDialog).getByLabelText('作者'), '回收站里的作者');
  await user.click(within(entryDialog).getByRole('button', { name: '保存收藏' }));
  await entryRow('回收站里的作者');
  await openFolders(user);
  await user.click(screen.getByRole('button', { name: '原收藏夹' }));
  await user.click(await screen.findByRole('button', { name: '原收藏夹 操作' }));
  await user.click(
    within(await screen.findByRole('dialog', { name: '原收藏夹' })).getByRole('button', {
      name: '删除',
    }),
  );
  const deletion = screen.getByRole('dialog');
  await user.click(within(deletion).getByRole('radio', { name: '连同收藏夹移入回收站' }));
  await user.click(within(deletion).getByRole('button', { name: '删除' }));
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: '原收藏夹' })).not.toBeInTheDocument(),
  );
  await openFolders(user);
  await addAuthor(user, '备份中的作者');
  await openSettings(user);
  await user.click(screen.getByRole('radio', { name: '浅色' }));
  await user.click(screen.getByRole('checkbox', { name: '启用元数据识别' }));
  await user.click(screen.getByRole('button', { name: '保存偏好' }));
  await screen.findByText('偏好已保存。');
  const file = await download(user, captured);
  source.unmount();

  const target = openApp({ now: clock });
  await createFolder(user, 'Home', '本地收藏夹');
  await addAuthor(user, '本地作者');
  await addAuthor(user, '本地回收站作者');
  const toDiscard = await openRowDetail(user, '本地回收站作者');
  await user.click(within(toDiscard).getByRole('button', { name: '移入回收站' }));
  await waitFor(() => expect(screen.queryByText('本地回收站作者')).not.toBeInTheDocument());
  const before = await download(user, captured);
  await user.upload(screen.getByLabelText('备份文件'), file);
  await user.click(screen.getByRole('button', { name: '替换导入' }));
  const confirm = await screen.findByRole('dialog', { name: '替换本机数据？' });
  expect(within(confirm).getByText(/设置和回收站/)).toBeInTheDocument();
  await user.click(within(confirm).getByRole('button', { name: '取消' }));
  const cancelled = await download(user, captured);
  expect(await cancelled.text()).toBe(await before.text());

  await user.click(screen.getByRole('button', { name: '替换导入' }));
  await user.click(await screen.findByRole('button', { name: '确认替换' }));
  await screen.findByText('本机数据已替换。');
  expect(screen.getByRole('radio', { name: '浅色' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: '启用元数据识别' })).not.toBeChecked();
  await openFolders(user);
  expect(screen.queryByRole('button', { name: '本地收藏夹' })).not.toBeInTheDocument();
  const restored = await download(user, captured);
  expect(await restored.text()).toBe(await file.text());

  target.unmount();
  target.close();
  openApp({ databasePath: target.databasePath, directory: target.directory, now: clock });
  expect(await entryRow('备份中的作者')).toBeInTheDocument();
  expect(screen.queryByRole('row', { name: /本地作者/ })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '回收站' }));
  const trash = await screen.findByRole('region', { name: '回收站项目表格' });
  expect(within(trash).getByText('30 天')).toBeInTheDocument();
  const detail = await openTrashRowDetail(user, '原收藏夹');
  await user.click(within(detail).getByRole('button', { name: '恢复' }));
  await openFolders(user);
  await user.click(await screen.findByRole('button', { name: '原子收藏夹' }));
  const entry = await entryRow('回收站里的作者');
  // The table shows collection names; the full path stays on the tag as its title.
  expect(within(entry).getByTitle('Home')).toBeInTheDocument();
  expect(within(entry).getByTitle('Home / 原收藏夹 / 原子收藏夹')).toBeInTheDocument();
  expect(within(entry).getByText('可恢复')).toBeInTheDocument();
  expect(within(entry).getByText('小红书')).toBeInTheDocument();
});

it('groups recognition, labels, backup and trash controls in settings', async () => {
  const user = userSetup();
  openApp();
  await openSettings(user);

  for (const name of ['外观', '识别', '标签', '数据', '回收站']) {
    expect(screen.getByRole('region', { name })).toBeInTheDocument();
  }
  expect(
    within(screen.getByRole('region', { name: '标签' })).getByRole('button', {
      name: '管理平台标签',
    }),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole('region', { name: '标签' })).getByRole('button', {
      name: '管理内容标签',
    }),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole('region', { name: '数据' })).getByRole('button', {
      name: '导出 JSON 备份',
    }),
  ).toBeInTheDocument();

  await user.click(
    within(screen.getByRole('region', { name: '回收站' })).getByRole('button', {
      name: '打开回收站',
    }),
  );
  expect(await screen.findByRole('heading', { name: '回收站' })).toBeInTheDocument();
});

it('opens platform label management and trash cleanup from settings', async () => {
  const user = userSetup();
  const database = openTestRepository();
  databases.push(database);
  await database.repository.init();
  const created = await database.repository.createEntry({
    title: '',
    url: '',
    author: '待清理的作者',
    platformLabelId: '',
    contentLabels: '',
    folderIds: ['home'],
  });
  if (!created.ok) throw new Error('Could not seed the trash entry');
  await database.repository.deleteEntry(created.entry.id);
  renderApp(database);
  await screen.findByRole('heading', { name: 'Home' });
  await openSettings(user);
  await user.click(screen.getByRole('button', { name: '管理平台标签' }));
  await user.type(screen.getByLabelText('新平台标签'), '新平台');
  await user.click(screen.getByRole('button', { name: '添加平台标签' }));
  expect(await screen.findByRole('button', { name: '重命名 新平台' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '打开回收站' }));
  await screen.findByRole('heading', { name: '回收站' });
  const trash = await screen.findByRole('region', { name: '回收站项目表格' });
  expect(within(trash).getByText('30 天')).toBeInTheDocument();
  const clear = within(trash.parentElement!.querySelector('.toolbar')!).getByRole('button', {
    name: '清空回收站',
  });
  expect(screen.getAllByRole('button', { name: '清空回收站' })).toHaveLength(1);
  await user.click(clear);
  const confirm = await screen.findByRole('dialog', { name: '清空回收站？' });
  await user.click(within(confirm).getByRole('button', { name: '清空回收站' }));
  expect(await screen.findByText('回收站是空的。')).toBeInTheDocument();
});

it('rejects malformed JSON, future versions, and checksum failures without offering to replace', async () => {
  const user = userSetup();
  const captured = captureDownload();
  openApp();
  await screen.findByRole('heading', { name: 'Home' });
  await addAuthor(user, '当前作者');
  const original = await download(user, captured);
  const backup = JSON.parse(await original.text());
  const invalidFiles = [
    ['{ "format":', '文件格式无效'],
    [JSON.stringify({ ...backup, version: 999 }), '此备份版本不受支持。'],
    [
      JSON.stringify({ ...backup, data: { ...backup.data, entries: [] } }),
      '备份数据不完整或已损坏。',
    ],
    [JSON.stringify({ ...backup, data: { ...backup.data, trash_groups: null } }), '文件格式无效'],
  ] as const;
  for (const [contents, message] of invalidFiles) {
    await user.upload(
      screen.getByLabelText('备份文件'),
      new File([contents], 'invalid.json', { type: 'application/json' }),
    );
    await user.click(screen.getByRole('button', { name: '替换导入' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  }
  expect(await (await download(user, captured)).text()).toBe(await original.text());
});

async function setOpacity(user: User, key: string, times = 1) {
  const slider = screen.getByRole('slider', { name: '面板透明度' });
  slider.focus();
  for (let i = 0; i < times; i++) await user.keyboard(`{${key}}`);
  return slider;
}

const appearanceSection = () =>
  screen.getByRole('region', { name: '外观' }) ??
  screen.getByRole('heading', { name: '外观' }).closest('section')!;

it('applies the panel opacity live, clamped to 55–100, and persists it across remount', async () => {
  const user = userSetup();
  const first = openApp();
  await openSettings(user);

  const slider = await setOpacity(user, 'ArrowLeft');
  expect(slider).toHaveAttribute('aria-valuemin', '55');
  expect(slider).toHaveAttribute('aria-valuemax', '100');
  expect(slider).toHaveAttribute('aria-valuenow', '90');
  expect(within(appearanceSection()).getByText('90%')).toBeInTheDocument();
  expect(document.documentElement.style.getPropertyValue('--surface-alpha')).toBe('0.9');

  // Home/End bottom out at the documented range, never at the control's number range.
  await setOpacity(user, 'Home');
  expect(slider).toHaveAttribute('aria-valuenow', '55');
  expect(within(appearanceSection()).getByText('55%')).toBeInTheDocument();
  expect(document.documentElement.style.getPropertyValue('--surface-alpha')).toBe('0.55');
  await setOpacity(user, 'End');
  expect(slider).toHaveAttribute('aria-valuenow', '100');
  expect(document.documentElement.style.getPropertyValue('--surface-alpha')).toBe('1');
  await setOpacity(user, 'PageDown');
  expect(slider).toHaveAttribute('aria-valuenow', '90');

  first.unmount();
  openApp();
  await openSettings(user);
  expect(screen.getByRole('slider', { name: '面板透明度' })).toHaveAttribute('aria-valuenow', '90');
  expect(document.documentElement.style.getPropertyValue('--surface-alpha')).toBe('0.9');
});

it('keeps reduced motion as an app switch that survives a restart', async () => {
  const user = userSetup();
  const first = openApp();
  await openSettings(user);
  const toggle = screen.getByRole('checkbox', { name: '减少动效' });
  expect(toggle).not.toBeChecked();
  expect(document.documentElement.dataset.motion).toBe('full');

  await user.click(toggle);
  expect(toggle).toBeChecked();
  expect(document.documentElement.dataset.motion).toBe('reduced');

  first.unmount();
  openApp();
  await openSettings(user);
  expect(screen.getByRole('checkbox', { name: '减少动效' })).toBeChecked();
  expect(document.documentElement.dataset.motion).toBe('reduced');
});

function stubColorScheme(matches: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches,
    media: '(prefers-color-scheme: light)',
    onchange: null,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  } as unknown as MediaQueryList;
  vi.spyOn(window, 'matchMedia').mockImplementation((media: string) =>
    media.includes('prefers-color-scheme')
      ? query
      : ({ ...query, matches: false } as MediaQueryList),
  );
  return {
    flip: (next: boolean) => {
      (query as { matches: boolean }).matches = next;
      for (const listener of listeners) listener();
    },
    listenerCount: () => listeners.size,
  };
}

it('follows the operating system while the theme is 系统 and unsubscribes on an explicit theme', async () => {
  const user = userSetup();
  const system = stubColorScheme(false);
  openApp();
  await openSettings(user);

  const systemRadio = screen.getByRole('radio', { name: '系统' });
  expect(systemRadio).toBeChecked();
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
  expect(system.listenerCount()).toBeGreaterThan(0);

  system.flip(true);
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'));
  expect(document.documentElement.classList.contains('light')).toBe(true);

  // Choosing an explicit theme stops following the OS.
  await user.click(screen.getByRole('radio', { name: '深色' }));
  await waitFor(() => expect(system.listenerCount()).toBe(0));
  system.flip(false);
  expect(document.documentElement.dataset.theme).toBe('dark');
});

it('lets the app switch win over an operating system that asks for reduced motion', async () => {
  const user = userSetup();
  const query = {
    matches: true,
    media: '(prefers-reduced-motion: reduce)',
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  } as unknown as MediaQueryList;
  vi.spyOn(window, 'matchMedia').mockImplementation((media: string) =>
    media.includes('prefers-reduced-motion')
      ? query
      : ({ ...query, matches: false } as MediaQueryList),
  );
  openApp();
  await openSettings(user);

  const toggle = screen.getByRole('checkbox', { name: '减少动效' });
  expect(toggle).not.toBeChecked();
  expect(document.documentElement.dataset.motion).toBe('full');

  await user.click(toggle);
  expect(document.documentElement.dataset.motion).toBe('reduced');
  // The OS preference never overrides the app switch in either direction.
  await user.click(toggle);
  expect(document.documentElement.dataset.motion).toBe('full');
});

function installAnimations() {
  let calls = 0;
  const rect = (): DOMRect =>
    ({
      x: 10,
      y: 10,
      left: 10,
      top: 10,
      right: 210,
      bottom: 50,
      width: 200,
      height: 40,
      toJSON: () => ({}),
    }) as DOMRect;
  // jsdom has no layout: only the elements the ball transition measures get a box, so
  // component internals (CardSwap's card geometry) keep their zero-size behaviour.
  const measured = '.orb-hit, .brand-orb, .nav-slot, .morph-ghost';
  const originalRect = Object.getOwnPropertyDescriptor(Element.prototype, 'getBoundingClientRect');
  const original = originalRect?.value as (() => DOMRect) | undefined;
  Object.defineProperty(Element.prototype, 'getBoundingClientRect', {
    configurable: true,
    writable: true,
    value: function (this: Element) {
      return this.matches(measured) ? rect() : (original?.call(this) as DOMRect);
    },
  });
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    writable: true,
    value: function () {
      calls += 1;
      return {
        finished: Promise.resolve(),
        cancel: () => {},
        play: () => {},
        pause: () => {},
      } as unknown as Animation;
    },
  });
  return {
    count: () => calls,
    restore: () => {
      delete (Element.prototype as unknown as { animate?: unknown }).animate;
      if (originalRect === undefined) {
        delete (Element.prototype as unknown as { getBoundingClientRect?: unknown })
          .getBoundingClientRect;
      } else {
        Object.defineProperty(Element.prototype, 'getBoundingClientRect', originalRect);
      }
    },
  };
}

it('skips the ball transition under reduced motion and keeps the destination usable', async () => {
  const user = userSetup();
  const animations = installAnimations();
  try {
    // `openApp` opens the collections page through the ball, so the transition has run.
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await waitFor(() => expect(animations.count()).toBeGreaterThan(0));

    await openSettings(user);
    await user.click(screen.getByRole('checkbox', { name: '减少动效' }));
    expect(document.documentElement.dataset.motion).toBe('reduced');
    const travelled = animations.count();

    // Returning and entering again under the app switch: not one animation.
    await user.click(screen.getByRole('button', { name: '回到启动球' }));
    await user.click(await screen.findByRole('button', { name: '打开页面切换器' }));
    await waitFor(() =>
      expect(document.querySelector('[data-front] [role="group"]')).toHaveAttribute(
        'aria-label',
        '收藏夹页',
      ),
    );
    await user.keyboard('{ArrowRight}');
    await waitFor(() =>
      expect(document.querySelector('[data-front] [role="group"]')).toHaveAttribute(
        'aria-label',
        '筛选页',
      ),
    );
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('heading', { name: '筛选页' })).toBeInTheDocument();
    expect(animations.count()).toBe(travelled);
    // The page is immediately usable: its own navigation and controls work.
    await user.click(screen.getByRole('button', { name: '回收站' }));
    expect(await screen.findByRole('heading', { name: '回收站' })).toBeInTheDocument();
  } finally {
    animations.restore();
  }
});

it('keeps the entry ball, page previews and navigation on the selected theme', async () => {
  const user = userSetup();
  openApp();
  await openSettings(user);
  await user.click(screen.getByRole('radio', { name: '浅色' }));

  await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'));
  expect(document.documentElement.classList.contains('light')).toBe(true);
  // The navigation and the picker follow the same palette as the workspace.
  expect(document.documentElement.dataset.theme).toBe('light');

  await user.click(screen.getByRole('button', { name: '回到启动球' }));
  await user.click(await screen.findByRole('button', { name: '打开页面切换器' }));
  const deck = document.querySelector<HTMLElement>('.card-swap');
  expect(deck?.style.getPropertyValue('--swap-tile')).toContain('#ffffff');

  await user.keyboard('{Escape}');
  await user.click(await screen.findByRole('button', { name: '打开页面切换器' }));
  await screen.findByRole('dialog', { name: '选择页面' });
});
