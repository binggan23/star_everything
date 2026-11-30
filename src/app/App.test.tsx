import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { enterWorkspace } from '../test/enterWorkspace';
import { createTestRecognizer } from '../test/support/publicPageFetcher';
import { openTestRepository } from '../test/support/testRepository';
import type { OpenTestRepositoryOptions, TestRepository } from '../test/support/testRepository';
import { App } from './App';

let opened: TestRepository | undefined;
const views: ReturnType<typeof render>[] = [];

afterEach(() => {
  for (const view of views.splice(0)) view.unmount();
  opened?.dispose();
  opened = undefined;
});

function openApp(options: OpenTestRepositoryOptions = {}) {
  opened = openTestRepository(options);
  const { recognizer } = createTestRecognizer();
  const view = render(<App repository={opened.repository} recognizer={recognizer} />);
  views.push(view);
  enterWorkspace();
  return { ...opened, ...view };
}

/** The collections page keeps the create form off the page until the user asks for it. */
async function openCreateForm(user: ReturnType<typeof userEvent.setup>) {
  if (document.querySelector('dialog.entry-dialog[open]') === null) {
    await user.click(screen.getByRole('button', { name: '新增收藏' }));
  }
  return screen.findByLabelText('作者');
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A row of the entry table, addressed by any of its values. */
function entryRow(name: string, scope?: HTMLElement): Promise<HTMLElement> {
  const query = within(scope ?? document.body);
  return query.findByRole('row', { name: new RegExp(escape(name)) });
}

/** Opens the row detail from its row, the way a keyboard user reaches it. */
async function openRowDetail(user: ReturnType<typeof userEvent.setup>, name: string) {
  const row = await entryRow(name);
  row.focus();
  await user.keyboard('{Enter}');
  return screen.findByRole('region', { name: '收藏详情' });
}

/** Opens a trash row's detail, where restore and permanent deletion now live. */
async function openTrashRowDetail(
  user: ReturnType<typeof userEvent.setup>,
  trash: HTMLElement,
  name: string,
) {
  await user.click(within(trash).getByRole('row', { name: new RegExp(escape(name)) }));
  return screen.findByRole('region', { name: '回收站项目详情' });
}

/** Moves an entry to the trash through its row detail; the table has no action column. */
async function discardEntry(user: ReturnType<typeof userEvent.setup>, name: string) {
  const detail = await openRowDetail(user, name);
  await user.click(within(detail).getByRole('button', { name: '移入回收站' }));
  await waitFor(() =>
    expect(screen.queryByRole('region', { name: '收藏详情' })).not.toBeInTheDocument(),
  );
}

async function openSettings(user: ReturnType<typeof userEvent.setup>) {
  if (screen.queryByRole('heading', { name: '设置' }) !== null) return;
  await user.click(screen.getByRole('button', { name: '设置' }));
  await screen.findByRole('heading', { name: '设置' });
}

async function openLabelManager(user: ReturnType<typeof userEvent.setup>, type: '平台' | '内容') {
  if (screen.queryByRole('heading', { name: '设置' }) === null) await openSettings(user);
  const name = type === '平台' ? '管理平台标签' : '管理内容标签';
  const toggle = screen.getByRole('button', { name });
  if (toggle.getAttribute('aria-expanded') !== 'true') await user.click(toggle);
}

async function showFilterPage(user: ReturnType<typeof userEvent.setup>) {
  if (screen.queryByRole('heading', { name: '筛选页' }) === null) {
    await user.click(screen.getByRole('button', { name: '筛选页' }));
    await screen.findByRole('heading', { name: '筛选页' });
  }
}

async function openFilter(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '筛选页' }));
  await screen.findByRole('heading', { name: '筛选页' });
  await user.click(screen.getByRole('button', { name: '新增收藏' }));
}

async function columnDialog(user: ReturnType<typeof userEvent.setup>, label: string) {
  await showFilterPage(user);
  await user.click(screen.getByRole('button', { name: `${label}列排序与筛选` }));
  return screen.findByRole('dialog', { name: label });
}

async function applyFilterChoice(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  option: string,
) {
  const dialog = await columnDialog(user, label);
  await user.click(within(dialog).getByRole('checkbox', { name: option }));
  await user.click(within(dialog).getByRole('button', { name: '应用' }));
}

async function expectFilterChoice(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  option: string,
) {
  const dialog = await columnDialog(user, label);
  expect(within(dialog).getByRole('checkbox', { name: option })).toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: '取消' }));
}

async function expectNoFilterChoice(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  option: string,
) {
  const dialog = await columnDialog(user, label);
  expect(within(dialog).queryByRole('checkbox', { name: option })).not.toBeInTheDocument();
  await user.click(within(dialog).getByRole('button', { name: '取消' }));
}

/** Fails when no row matches, i.e. the entry is not anywhere in the list. */
function expectNoEntryRow(name: string) {
  expect(screen.queryByRole('row', { name: new RegExp(escape(name)) })).not.toBeInTheDocument();
}

/** The full collection paths a row shows, read from the tags' titles (order-independent). */
function rowFolderPaths(row: HTMLElement): string[] {
  return within(row)
    .queryAllByTitle(/Home/)
    .map((tag) => tag.getAttribute('title') ?? '')
    .sort();
}

/** Opens the edit form from the row detail. */
async function editEntry(user: ReturnType<typeof userEvent.setup>, name: string) {
  const detail = await openRowDetail(user, name);
  await user.click(within(detail).getByRole('button', { name: '编辑' }));
}

async function openFolders(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '收藏夹页' }));
}

async function openFolderAction(user: ReturnType<typeof userEvent.setup>, action: string) {
  const selected = screen.getByRole('tree').querySelector('[aria-current="page"]');
  if (!(selected instanceof HTMLElement)) throw new Error('No selected collection row');
  const name = selected.textContent?.trim() ?? '';
  await user.click(screen.getByRole('button', { name: `${name} 操作` }));
  const menu = await screen.findByRole('dialog', { name });
  await user.click(within(menu).getByRole('button', { name: action }));
  if (action !== '新建子收藏夹') return;
}

async function createCollection(
  user: ReturnType<typeof userEvent.setup>,
  parentName: string,
  name: string,
) {
  await user.click(await screen.findByRole('button', { name: parentName }));
  await user.click(await screen.findByRole('button', { name: '新增收藏夹' }));
  await user.type(screen.getByLabelText('名称'), name);
  await user.click(screen.getByRole('button', { name: '创建' }));
  await screen.findByRole('button', { name });
}

async function addEntryTo(
  user: ReturnType<typeof userEvent.setup>,
  author: string,
  ...collectionPaths: string[]
) {
  await openCreateForm(user);
  for (const path of collectionPaths) {
    await user.click(screen.getByRole('checkbox', { name: path }));
  }
  await user.type(screen.getByLabelText('作者'), author);
  await user.click(screen.getByRole('button', { name: '保存收藏' }));
  await entryRow(author);
}

describe('collection', () => {
  it('starts in Home and keeps a separate all-entries entry point', async () => {
    const user = userEvent.setup();
    openApp();

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: '筛选页' })).toBeInTheDocument();
    expect(screen.getByText('没有符合条件的条目。')).toBeInTheDocument();

    await openFilter(user);

    expect(await screen.findByRole('heading', { name: '筛选页' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '筛选页' })).toHaveAttribute('aria-current', 'page');
  });

  it('saves an entry that has only a URL', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('网址'), 'https://www.bilibili.com/video/BV1xx411c7mD');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));

    expect(
      await screen.findByText('https://www.bilibili.com/video/BV1xx411c7mD'),
    ).toBeInTheDocument();
    expect(screen.queryByText('还没有收藏条目。')).not.toBeInTheDocument();
  });

  it('saves an entry that has only an author', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '老番茄');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));

    expect(await entryRow('老番茄')).toBeInTheDocument();
    expect(screen.queryByText('没有符合条件的条目。')).not.toBeInTheDocument();
  });

  it('saves an entry that has both a URL and an author', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('网址'), 'https://space.bilibili.com/546195');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '老番茄');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));

    const row = await entryRow('老番茄');
    expect(within(row).getByText('老番茄')).toBeInTheDocument();
    await openRowDetail(user, '老番茄');
    expect(
      screen.getByRole('link', { name: 'https://space.bilibili.com/546195' }),
    ).toBeInTheDocument();
  });

  it('rejects an entry with neither a URL nor an author and explains how to fix it', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '   ');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));

    expect(await screen.findByText('请填写网址或作者。')).toBeInTheDocument();
    expect(screen.getByLabelText('网址')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('作者')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('网址')).toHaveFocus();
    expect(screen.getByLabelText('作者')).toHaveValue('   ');
    expect(await screen.findByRole('table', { name: '收藏条目' })).toBeInTheDocument();
    expect(within(screen.getByRole('table')).queryAllByRole('row')).toHaveLength(2);
    expect(screen.getByText('没有符合条件的条目。')).toBeInTheDocument();
  });

  it('allows several entries with the same URL', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);
    const url = 'https://www.douyin.com/video/7300000000000000000';

    for (const expectedCount of [1, 2]) {
      await openCreateForm(user);
      await openCreateForm(user);
      await user.type(screen.getByLabelText('网址'), url);
      await user.click(screen.getByRole('button', { name: '保存收藏' }));
      await waitFor(() => expect(screen.getAllByText(url)).toHaveLength(expectedCount));
    }
  });

  it('defaults the collections dialog to the selected folder and returns focus on cancel', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    const selectedFolder = await screen.findByRole('button', { name: '科技' });
    await user.click(selectedFolder);
    await screen.findByRole('heading', { name: 'Home / 科技' });

    await user.click(screen.getByRole('button', { name: '新增收藏' }));
    const dialog = await screen.findByRole('dialog', { name: '新增收藏' });
    expect(within(dialog).getByRole('checkbox', { name: 'Home / 科技' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: '取消' }));

    expect(screen.getByRole('button', { name: '新增收藏' })).toHaveFocus();
    expect(screen.queryByRole('dialog', { name: '新增收藏' })).not.toBeInTheDocument();
  });

  it('defaults filter-page additions to Home', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await user.click(screen.getByRole('button', { name: '筛选页' }));
    await user.click(screen.getByRole('button', { name: '新增收藏' }));
    const dialog = await screen.findByRole('dialog', { name: '新增收藏' });
    expect(within(dialog).getByRole('checkbox', { name: 'Home' })).toBeChecked();
    await user.type(within(dialog).getByLabelText('作者'), '筛选页作者');
    await user.click(within(dialog).getByRole('button', { name: '保存收藏' }));
    expect(await entryRow('筛选页作者')).toBeInTheDocument();
  });

  it('files new entries under the Home root', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '影视飓风');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('影视飓风');

    await user.click(screen.getByRole('button', { name: 'Home' }));

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(await entryRow('影视飓风')).toBeInTheDocument();
  });

  it('keeps entries after the application restarts', async () => {
    const user = userEvent.setup();
    const first = openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('网址'), 'https://www.xiaohongshu.com/explore/123');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await screen.findByText('https://www.xiaohongshu.com/explore/123');

    first.unmount();
    first.close();
    opened = undefined;

    openApp({ databasePath: first.databasePath, directory: first.directory });

    expect(await screen.findByText('https://www.xiaohongshu.com/explore/123')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument();
  });

  it('edits an existing entry', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '老师好我叫何同学');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('老师好我叫何同学');

    await editEntry(user, '老师好我叫何同学');
    const authorField = screen.getByLabelText('作者');
    await user.clear(authorField);
    await user.type(authorField, '何同学');
    await user.click(screen.getByRole('button', { name: '保存修改' }));

    expect(await entryRow('何同学')).toBeInTheDocument();
    expect(screen.queryByText('老师好我叫何同学')).not.toBeInTheDocument();
  });

  it('rejects an edit that removes both the URL and the author and keeps the saved entry', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '老番茄');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('老番茄');

    await editEntry(user, '老番茄');
    await openCreateForm(user);
    await user.clear(screen.getByLabelText('作者'));
    await user.click(screen.getByRole('button', { name: '保存修改' }));

    expect(await screen.findByText('请填写网址或作者。')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '取消' }));

    expect(await entryRow('老番茄')).toBeInTheDocument();
  });
});
describe('nested collections', () => {
  it('creates a collection under Home and browses it', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });

    await user.click(screen.getByRole('button', { name: 'Home' }));
    await screen.findByRole('heading', { name: 'Home' });

    await user.click(screen.getByRole('button', { name: '新增收藏夹' }));
    await user.type(screen.getByLabelText('名称'), '科技');
    await user.click(screen.getByRole('button', { name: '创建' }));

    const tech = await screen.findByRole('button', { name: '科技' });
    await user.click(tech);

    expect(await screen.findByRole('heading', { name: 'Home / 科技' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '科技' })).toHaveAttribute('aria-current', 'page');
  });

  it('nests a collection under the selected collection', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });

    await user.click(screen.getByRole('button', { name: 'Home' }));
    await user.click(await screen.findByRole('button', { name: '新增收藏夹' }));
    await user.type(screen.getByLabelText('名称'), '科技');
    await user.click(screen.getByRole('button', { name: '创建' }));
    await user.click(await screen.findByRole('button', { name: '科技' }));

    await user.click(await screen.findByRole('button', { name: '新增收藏夹' }));
    await user.type(screen.getByLabelText('名称'), '前端');
    await user.click(screen.getByRole('button', { name: '创建' }));
    await user.click(await screen.findByRole('button', { name: '前端' }));

    expect(await screen.findByRole('heading', { name: 'Home / 科技 / 前端' })).toBeInTheDocument();
  });

  it('renames a collection and updates its path', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await user.click(await screen.findByRole('button', { name: '科技' }));

    await openFolderAction(user, '重命名');
    const nameField = screen.getByLabelText('名称');
    expect(nameField).toHaveValue('科技');
    await user.clear(nameField);
    await user.type(nameField, '科技前沿');
    await user.click(screen.getByRole('button', { name: '保存' }));

    expect(await screen.findByRole('heading', { name: 'Home / 科技前沿' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '科技前沿' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.queryByRole('button', { name: '科技' })).not.toBeInTheDocument();
  });

  it('moves a collection under another collection and updates its path', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await createCollection(user, 'Home', '生活');
    await user.click(await screen.findByRole('button', { name: '生活' }));

    await openFolderAction(user, '移动');
    await user.selectOptions(
      screen.getByLabelText('移动到'),
      screen.getByRole('option', { name: 'Home / 科技' }),
    );
    await user.click(screen.getByRole('button', { name: '移动' }));

    expect(await screen.findByRole('heading', { name: 'Home / 科技 / 生活' })).toBeInTheDocument();
  });

  it('refuses to move a collection into its own descendant', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await user.click(await screen.findByRole('button', { name: '科技' }));
    await createCollection(user, '科技', '前端');
    await user.click(await screen.findByRole('button', { name: '科技' }));

    await openFolderAction(user, '移动');
    expect(screen.queryByRole('option', { name: 'Home / 科技 / 前端' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '取消' }));
    expect(await screen.findByRole('heading', { name: 'Home / 科技' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '前端' }));
    expect(await screen.findByRole('heading', { name: 'Home / 科技 / 前端' })).toBeInTheDocument();
  });

  it('refuses to move a collection into itself', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await user.click(await screen.findByRole('button', { name: '科技' }));

    await openFolderAction(user, '移动');
    expect(screen.queryByRole('option', { name: 'Home / 科技' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '取消' }));
    expect(screen.getByRole('heading', { name: 'Home / 科技' })).toBeInTheDocument();
  });

  it('keeps an entry in multiple collections across restarts', async () => {
    const user = userEvent.setup();
    const first = openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await createCollection(user, 'Home', '生活');

    await openFilter(user);
    await user.type(screen.getByLabelText('作者'), '老番茄');
    await user.click(screen.getByRole('checkbox', { name: 'Home / 科技' }));
    await user.click(screen.getByRole('checkbox', { name: 'Home / 生活' }));
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('老番茄');

    await openFolders(user);
    await user.click(await screen.findByRole('button', { name: '科技' }));
    expect(await entryRow('老番茄')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '生活' }));
    expect(await entryRow('老番茄')).toBeInTheDocument();

    first.unmount();
    first.close();
    opened = undefined;

    openApp({ databasePath: first.databasePath, directory: first.directory });
    await screen.findByRole('heading', { name: 'Home' });
    await user.click(await screen.findByRole('button', { name: '生活' }));
    expect(await entryRow('老番茄')).toBeInTheDocument();
  });

  it('filters a collection including its descendants', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await user.click(await screen.findByRole('button', { name: '科技' }));
    await createCollection(user, '科技', '前端');
    await createCollection(user, 'Home', '生活');

    await openFilter(user);
    await user.type(screen.getByLabelText('作者'), '组件库');
    await user.click(screen.getByRole('checkbox', { name: 'Home' }));
    await user.click(screen.getByRole('checkbox', { name: 'Home / 科技 / 前端' }));
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await openFolders(user);
    await screen.findByRole('button', { name: '科技' });

    await user.click(screen.getByRole('button', { name: '科技' }));
    expect(await entryRow('组件库')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '前端' }));
    expect(await entryRow('组件库')).toBeInTheDocument();

    await openFolders(user);
    await user.click(screen.getByRole('button', { name: '生活' }));
    expect(await screen.findByText('没有符合条件的条目。')).toBeInTheDocument();
  });

  it('searches collection paths and other text fields', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', 'Rust 笔记');

    await openFilter(user);
    await user.type(screen.getByLabelText('作者'), '影视飓风');
    await user.click(screen.getByRole('checkbox', { name: 'Home' }));
    await user.click(screen.getByRole('checkbox', { name: 'Home / Rust 笔记' }));
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('影视飓风');

    const search = screen.getByRole('searchbox', { name: '搜索' });
    await user.type(search, 'rust');
    expect(await entryRow('影视飓风')).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, '影视');
    expect(await entryRow('影视飓风')).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, '不存在');
    expect(await screen.findByText('没有匹配结果。')).toBeInTheDocument();
  });

  it('combines search with a collection filter using AND', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await createCollection(user, 'Home', '生活');

    await openFilter(user);
    await addEntryTo(user, '番茄工作法', 'Home / 科技');
    await addEntryTo(user, '其他条目', 'Home / 科技');
    await addEntryTo(user, '番茄日记', 'Home / 生活');

    const search = screen.getByRole('searchbox', { name: '搜索' });
    await user.type(search, '番茄');
    expect(await entryRow('番茄工作法')).toBeInTheDocument();
    expect(await entryRow('番茄日记')).toBeInTheDocument();
    await waitFor(() => expectNoEntryRow('其他条目'));

    await openFolders(user);
    await user.click(screen.getByRole('button', { name: '科技' }));
    expect(await entryRow('番茄工作法')).toBeInTheDocument();
    expect(await entryRow('其他条目')).toBeInTheDocument();
    expectNoEntryRow('番茄日记');

    // Each page keeps its own query: folder membership still scopes 收藏夹页,
    // while returning to 筛选页 preserves that page's narrowed result.
    await openFilter(user);
    expect(screen.getByRole('searchbox', { name: '搜索' })).toHaveValue('番茄');
    expect(await entryRow('番茄工作法')).toBeInTheDocument();
    expect(await entryRow('番茄日记')).toBeInTheDocument();
    expectNoEntryRow('其他条目');
  });

  it("changes an entry's collections by editing its memberships", async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await createCollection(user, 'Home', '生活');

    await openFilter(user);
    await addEntryTo(user, '影视飓风', 'Home / 科技');

    await openFolders(user);
    await user.click(screen.getByRole('button', { name: '生活' }));
    expect(await screen.findByText('没有符合条件的条目。')).toBeInTheDocument();

    await openFilter(user);
    await editEntry(user, '影视飓风');
    await user.click(screen.getByRole('checkbox', { name: 'Home / 科技' }));
    await user.click(screen.getByRole('checkbox', { name: 'Home / 生活' }));
    await user.click(screen.getByRole('button', { name: '保存修改' }));
    await entryRow('影视飓风');

    await openFolders(user);
    await user.click(screen.getByRole('button', { name: '生活' }));
    expect(await entryRow('影视飓风')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '科技' }));
    expect(await screen.findByText('没有符合条件的条目。')).toBeInTheDocument();
  });

  async function addEntryTo(
    user: ReturnType<typeof userEvent.setup>,
    author: string,
    collectionPath: string,
  ) {
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), author);
    await user.click(screen.getByRole('checkbox', { name: 'Home' }));
    await user.click(screen.getByRole('checkbox', { name: collectionPath }));
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow(author);
  }

  async function openFolderAction(user: ReturnType<typeof userEvent.setup>, action: string) {
    const selected = screen.getByRole('tree').querySelector('[aria-current="page"]');
    if (!(selected instanceof HTMLElement)) throw new Error('No selected collection row');
    const name = selected.textContent?.trim() ?? '';
    await user.click(screen.getByRole('button', { name: `${name} 操作` }));
    const menu = await screen.findByRole('dialog', { name });
    await user.click(within(menu).getByRole('button', { name: action }));
    if (action !== '新建子收藏夹') return;
  }

  async function createCollection(
    user: ReturnType<typeof userEvent.setup>,
    parentName: string,
    name: string,
  ) {
    await user.click(await screen.findByRole('button', { name: parentName }));
    await user.click(await screen.findByRole('button', { name: '新增收藏夹' }));
    await user.type(screen.getByLabelText('名称'), name);
    await user.click(screen.getByRole('button', { name: '创建' }));
    await screen.findByRole('button', { name });
  }
});
describe('labels and discovery', () => {
  it('keeps column filters independent between the filter and collections pages', async () => {
    const user = userEvent.setup();
    const { repository } = openApp();
    await screen.findByRole('heading', { name: 'Home' });
    for (const [title, platformLabelId] of [
      ['B站条目', 'platform-bilibili'],
      ['抖音条目', 'platform-douyin'],
    ] as const) {
      const result = await repository.createEntry({
        title,
        url: `https://example.com/${title}`,
        author: '',
        platformLabelId,
        contentLabels: '',
        folderIds: ['home'],
      });
      if (!result.ok) throw new Error('Could not seed the filter isolation entry');
    }
    await showFilterPage(user);
    expect(await entryRow('B站条目')).toBeInTheDocument();
    expect(await entryRow('抖音条目')).toBeInTheDocument();

    await applyFilterChoice(user, '平台', 'Bilibili');
    expect(await entryRow('B站条目')).toBeInTheDocument();
    expectNoEntryRow('抖音条目');

    await openFolders(user);
    expect(await entryRow('B站条目')).toBeInTheDocument();
    expect(await entryRow('抖音条目')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '移除筛选：平台 · Bilibili' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '平台列排序与筛选' }));
    const dialog = await screen.findByRole('dialog', { name: '平台' });
    await user.click(within(dialog).getByRole('checkbox', { name: '抖音' }));
    await user.click(within(dialog).getByRole('button', { name: '应用' }));
    expect(await entryRow('抖音条目')).toBeInTheDocument();
    expectNoEntryRow('B站条目');
    expect(screen.getByRole('button', { name: '移除筛选：平台 · 抖音' })).toBeInTheDocument();

    await showFilterPage(user);
    expect(await entryRow('B站条目')).toBeInTheDocument();
    expectNoEntryRow('抖音条目');
    expect(screen.getByRole('button', { name: '移除筛选：平台 · Bilibili' })).toBeInTheDocument();

    await openFolders(user);
    await user.click(screen.getByRole('button', { name: '清除筛选' }));
    expect(await entryRow('B站条目')).toBeInTheDocument();
    expect(await entryRow('抖音条目')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '清除筛选' })).not.toBeInTheDocument();
  });

  it('applies ascending and descending sort choices to the visible table', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    const titleHeader = screen.getByRole('columnheader', { name: /标题/ });
    await user.click(within(titleHeader).getByRole('button', { name: '标题列排序与筛选' }));
    let dialog = await screen.findByRole('dialog', { name: '标题' });
    await user.click(within(dialog).getByRole('radio', { name: '升序' }));
    await user.click(within(dialog).getByRole('button', { name: '应用' }));
    expect(titleHeader).toHaveAttribute('aria-sort', 'ascending');

    await user.click(within(titleHeader).getByRole('button', { name: '标题列排序与筛选' }));
    dialog = await screen.findByRole('dialog', { name: '标题' });
    await user.click(within(dialog).getByRole('radio', { name: '降序' }));
    await user.click(within(dialog).getByRole('button', { name: '应用' }));
    expect(titleHeader).toHaveAttribute('aria-sort', 'descending');
  });

  it('removes an applied filter pill individually and clear-all also clears search', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await applyFilterChoice(user, '平台', 'Bilibili');
    const pill = screen.getByRole('button', { name: '移除筛选：平台 · Bilibili' });
    await user.click(pill);
    expect(
      screen.queryByRole('button', { name: '移除筛选：平台 · Bilibili' }),
    ).not.toBeInTheDocument();

    await applyFilterChoice(user, '平台', 'Bilibili');
    await user.type(screen.getByRole('searchbox', { name: '搜索' }), '不存在');
    await user.click(screen.getByRole('button', { name: '清除筛选' }));
    expect(screen.getByRole('searchbox', { name: '搜索' })).toHaveValue('');
    expect(
      screen.queryByRole('button', { name: '移除筛选：平台 · Bilibili' }),
    ).not.toBeInTheDocument();
  });

  it('opens filter details from the left and Escape restores row focus', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);
    await user.type(screen.getByLabelText('作者'), '键盘筛选作者');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));

    const row = await entryRow('键盘筛选作者');
    row.focus();
    await user.keyboard('{Enter}');
    const detail = await screen.findByRole('region', { name: '收藏详情' });
    expect(detail).toHaveAttribute('data-side', 'left');
    expect(detail).toHaveAttribute('data-placement', 'docked');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(row).toHaveFocus());
  });

  it('distinguishes loading and read failure on the filter page', async () => {
    const loadingRepository = openTestRepository();
    opened = loadingRepository;
    vi.spyOn(loadingRepository.repository, 'listEntries').mockReturnValue(new Promise(() => {}));
    const { recognizer } = createTestRecognizer();
    const view = render(<App repository={loadingRepository.repository} recognizer={recognizer} />);
    views.push(view);
    enterWorkspace();
    await userEvent.setup().click(await screen.findByRole('button', { name: '筛选页' }));
    expect(await screen.findByRole('status')).toHaveTextContent('加载中');
    view.unmount();
    views.pop();
    loadingRepository.dispose();
    opened = undefined;

    const failed = openTestRepository();
    opened = failed;
    vi.spyOn(failed.repository, 'listEntries').mockRejectedValue(new Error('read failed'));
    const failedView = render(<App repository={failed.repository} recognizer={recognizer} />);
    views.push(failedView);
    enterWorkspace();
    await userEvent.setup().click(await screen.findByRole('button', { name: '筛选页' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('无法读取本地数据');
  });

  it('applies column sorting only after applying the dialog', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await user.click(screen.getByRole('button', { name: '标题列排序与筛选' }));
    const dialog = await screen.findByRole('dialog', { name: '标题' });
    expect(within(dialog).getByRole('radio', { name: '升序' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: '升序' }));
    await user.click(within(dialog).getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('dialog', { name: '标题' })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /标题/ })).not.toHaveAttribute('aria-sort');
  });

  it('shows a filter page column dialog instead of inline filter groups', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await user.click(screen.getByRole('button', { name: '平台列排序与筛选' }));
    const dialog = await screen.findByRole('dialog', { name: '平台' });
    expect(within(dialog).getByRole('checkbox', { name: 'Bilibili' })).toBeInTheDocument();
  });

  it('offers the seeded platform labels as filters', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await expectFilterChoice(user, '平台', 'Bilibili');
    await expectFilterChoice(user, '平台', '抖音');
    await expectFilterChoice(user, '平台', '小红书');
  });

  it('adds, renames, and removes platform labels', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await openLabelManager(user, '平台');
    await user.type(screen.getByLabelText('新平台标签'), 'YouTube');
    await user.click(screen.getByRole('button', { name: '添加平台标签' }));

    await user.click(screen.getByRole('button', { name: '重命名 抖音' }));
    const nameField = screen.getByLabelText('平台标签名称');
    await user.clear(nameField);
    await user.type(nameField, 'Douyin');
    await user.click(screen.getByRole('button', { name: '保存' }));

    await user.click(screen.getByRole('button', { name: '删除 Bilibili' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: '删除 Bilibili' })).not.toBeInTheDocument(),
    );

    // Label management lives in Settings; the reusable filters live on 筛选页.
    await expectFilterChoice(user, '平台', 'YouTube');
    await expectFilterChoice(user, '平台', 'Douyin');
    await expectNoFilterChoice(user, '平台', '抖音');
    await expectNoFilterChoice(user, '平台', 'Bilibili');
    await expectFilterChoice(user, '平台', '小红书');
  });

  it('saves a titled entry with a platform label and content labels', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('标题'), 'React 教程');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('网址'), 'https://www.bilibili.com/video/BV1react');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), 'Alice');
    await user.selectOptions(
      screen.getByLabelText('平台标签'),
      screen.getByRole('option', { name: 'Bilibili' }),
    );
    await openCreateForm(user);
    await user.type(screen.getByLabelText('内容标签'), '#前端 #React');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));

    const row = await entryRow('React 教程');
    expect(within(row).getByText('React 教程')).toBeInTheDocument();
    expect(within(row).getByText('Alice')).toBeInTheDocument();
    expect(within(row).getByText('Bilibili')).toBeInTheDocument();
    expect(within(row).getByText('前端')).toBeInTheDocument();
    expect(within(row).getByText('React')).toBeInTheDocument();
    // The full URL lives in the row detail, not in the dense table cell.
    const detail = await openRowDetail(user, 'React 教程');
    expect(
      within(detail).getByRole('link', { name: 'https://www.bilibili.com/video/BV1react' }),
    ).toBeInTheDocument();
  });

  it('offers content labels used by saved entries as reusable filters', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    for (const [title, author, labels] of [
      ['第一篇', '作者一', '#音乐 #生活'],
      ['第二篇', '作者二', '#音乐'],
    ] as const) {
      await openCreateForm(user);
      await openCreateForm(user);
      await user.type(screen.getByLabelText('标题'), title);
      await openCreateForm(user);
      await openCreateForm(user);
      await user.type(screen.getByLabelText('作者'), author);
      await openCreateForm(user);
      await openCreateForm(user);
      await user.type(screen.getByLabelText('内容标签'), labels);
      await user.click(screen.getByRole('button', { name: '保存收藏' }));
      await entryRow(title);
    }

    await expectFilterChoice(user, '内容标签', '#音乐');
    await expectFilterChoice(user, '内容标签', '#音乐');
    await expectFilterChoice(user, '内容标签', '#生活');
  });

  it('keeps content labels available until the last use is removed', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    for (const [title, author, labels] of [
      ['第一篇', '作者一', '#音乐 #生活'],
      ['第二篇', '作者二', '#音乐'],
    ] as const) {
      await openCreateForm(user);
      await openCreateForm(user);
      await user.type(screen.getByLabelText('标题'), title);
      await openCreateForm(user);
      await openCreateForm(user);
      await user.type(screen.getByLabelText('作者'), author);
      await openCreateForm(user);
      await openCreateForm(user);
      await user.type(screen.getByLabelText('内容标签'), labels);
      await user.click(screen.getByRole('button', { name: '保存收藏' }));
      await entryRow(title);
    }

    await editEntry(user, '第一篇');
    await openCreateForm(user);
    await user.clear(screen.getByLabelText('内容标签'));
    await user.click(screen.getByRole('button', { name: '保存修改' }));

    await waitFor(() =>
      expect(screen.queryByRole('checkbox', { name: '#生活' })).not.toBeInTheDocument(),
    );
    await expectFilterChoice(user, '内容标签', '#音乐');

    await editEntry(user, '第二篇');
    await openCreateForm(user);
    await user.clear(screen.getByLabelText('内容标签'));
    await user.click(screen.getByRole('button', { name: '保存修改' }));

    await waitFor(() =>
      expect(screen.queryByRole('checkbox', { name: '#音乐' })).not.toBeInTheDocument(),
    );
    expect(await entryRow('第一篇')).toBeInTheDocument();
    expect(await entryRow('第二篇')).toBeInTheDocument();
  });

  it('searches titles, URLs, authors, platforms, and content labels case-insensitively', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('标题'), 'React 深入');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('网址'), 'https://Example.com/Course');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), 'Alice');
    await user.selectOptions(
      screen.getByLabelText('平台标签'),
      screen.getByRole('option', { name: 'Bilibili' }),
    );
    await openCreateForm(user);
    await user.type(screen.getByLabelText('内容标签'), '#Frontend');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await screen.findByText('React 深入');

    await openCreateForm(user);
    await user.type(screen.getByLabelText('标题'), '剪辑技巧');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '阿星');
    await user.selectOptions(
      screen.getByLabelText('平台标签'),
      screen.getByRole('option', { name: '抖音' }),
    );
    await openCreateForm(user);
    await user.type(screen.getByLabelText('内容标签'), '#视频');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await screen.findByText('剪辑技巧');

    const search = screen.getByLabelText('搜索');
    for (const query of ['react', 'example.COM', 'alice', 'bilibili', 'frontend']) {
      await user.clear(search);
      await user.type(search, query);
      expect(await entryRow('React 深入')).toBeInTheDocument();
      expectNoEntryRow('剪辑技巧');
    }
  });

  it('shows an empty-result state and clears search and filters without changing entries', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('标题'), 'React 入门');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), 'Alice');
    await user.selectOptions(
      screen.getByLabelText('平台标签'),
      screen.getByRole('option', { name: 'Bilibili' }),
    );
    await openCreateForm(user);
    await user.type(screen.getByLabelText('内容标签'), '#前端');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await screen.findByText('React 入门');

    await openCreateForm(user);
    await user.type(screen.getByLabelText('标题'), '剪辑技巧');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '阿星');
    await user.selectOptions(
      screen.getByLabelText('平台标签'),
      screen.getByRole('option', { name: '抖音' }),
    );
    await openCreateForm(user);
    await user.type(screen.getByLabelText('内容标签'), '#视频');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await screen.findByText('剪辑技巧');

    await applyFilterChoice(user, '平台', 'Bilibili');
    expect(await entryRow('React 入门')).toBeInTheDocument();
    expectNoEntryRow('剪辑技巧');

    await applyFilterChoice(user, '内容标签', '#视频');
    expect(await screen.findByText('没有匹配结果。')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '清除筛选' }));
    expect(await entryRow('React 入门')).toBeInTheDocument();
    expect(await entryRow('剪辑技巧')).toBeInTheDocument();
    expect(screen.queryByText('没有匹配结果。')).not.toBeInTheDocument();

    const search = screen.getByLabelText('搜索');
    await user.type(search, '不存在的关键词');
    expect(await screen.findByText('没有匹配结果。')).toBeInTheDocument();

    // The prototype only renders the pills block when a filter value is applied, and
    // 清除筛选 then clears the query too; prove both with a filter and a query in play.
    await applyFilterChoice(user, '平台', 'Bilibili');
    await user.click(screen.getByRole('button', { name: '清除筛选' }));
    expect(await entryRow('React 入门')).toBeInTheDocument();
    expect(await entryRow('剪辑技巧')).toBeInTheDocument();
    expect(search).toHaveValue('');
  });

  it('combines selected values with OR inside a dimension and AND across dimensions', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    const entries = [
      { title: 'React 前端', author: 'Alice', platform: 'Bilibili', labels: '#前端' },
      { title: '剪辑视频', author: '阿星', platform: '抖音', labels: '#视频' },
      { title: '今日穿搭', author: '小美', platform: '小红书', labels: '#时尚' },
      { title: 'React 进阶', author: 'Bob', platform: '抖音', labels: '#前端' },
    ] as const;

    for (const entry of entries) {
      await openCreateForm(user);
      await openCreateForm(user);
      await user.type(screen.getByLabelText('标题'), entry.title);
      await openCreateForm(user);
      await openCreateForm(user);
      await user.type(screen.getByLabelText('作者'), entry.author);
      await user.selectOptions(
        screen.getByLabelText('平台标签'),
        screen.getByRole('option', { name: entry.platform }),
      );
      await openCreateForm(user);
      await openCreateForm(user);
      await user.type(screen.getByLabelText('内容标签'), entry.labels);
      await user.click(screen.getByRole('button', { name: '保存收藏' }));
      await entryRow(entry.title);
    }

    await applyFilterChoice(user, '平台', 'Bilibili');
    await applyFilterChoice(user, '平台', '抖音');

    expect(await entryRow('React 前端')).toBeInTheDocument();
    expect(await entryRow('剪辑视频')).toBeInTheDocument();
    expect(await entryRow('React 进阶')).toBeInTheDocument();
    expectNoEntryRow('今日穿搭');

    await applyFilterChoice(user, '内容标签', '#前端');
    expect(await entryRow('React 前端')).toBeInTheDocument();
    expect(await entryRow('React 进阶')).toBeInTheDocument();
    expectNoEntryRow('剪辑视频');
    expectNoEntryRow('今日穿搭');

    await applyFilterChoice(user, '内容标签', '#视频');
    expect(await entryRow('React 前端')).toBeInTheDocument();
    expect(await entryRow('剪辑视频')).toBeInTheDocument();
    expect(await entryRow('React 进阶')).toBeInTheDocument();
    expectNoEntryRow('今日穿搭');
  });

  it('updates entries when a platform label is renamed and keeps them when it is removed', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('标题'), '一期作品');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), 'Alice');
    await user.selectOptions(
      screen.getByLabelText('平台标签'),
      screen.getByRole('option', { name: 'Bilibili' }),
    );
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('一期作品');

    await openLabelManager(user, '平台');
    await user.click(screen.getByRole('button', { name: '重命名 Bilibili' }));
    const nameField = screen.getByLabelText('平台标签名称');
    await user.clear(nameField);
    await user.type(nameField, 'B站');
    await user.click(screen.getByRole('button', { name: '保存' }));

    await showFilterPage(user);
    expect(await screen.findByRole('row', { name: /一期作品[\s\S]*B站/ })).toBeInTheDocument();

    await openLabelManager(user, '平台');
    await user.click(screen.getByRole('button', { name: '删除 B站' }));

    await waitFor(() => expect(screen.queryByText('B站')).not.toBeInTheDocument());
    await showFilterPage(user);
    expect(await entryRow('一期作品')).toBeInTheDocument();
    await expectNoFilterChoice(user, '平台', 'B站');
  });

  it('keeps custom platform labels and content labels after a restart', async () => {
    const user = userEvent.setup();
    const first = openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await openLabelManager(user, '平台');
    await user.type(screen.getByLabelText('新平台标签'), 'YouTube');
    await user.click(screen.getByRole('button', { name: '添加平台标签' }));
    await expectFilterChoice(user, '平台', 'YouTube');

    await showFilterPage(user);
    await user.click(screen.getByRole('button', { name: '新增收藏' }));
    await user.type(screen.getByLabelText('标题'), '旅行 Vlog');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '小林');
    await user.selectOptions(
      screen.getByLabelText('平台标签'),
      screen.getByRole('option', { name: 'YouTube' }),
    );
    await openCreateForm(user);
    await user.type(screen.getByLabelText('内容标签'), '#旅行');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('旅行 Vlog');

    first.unmount();
    first.close();
    opened = undefined;

    openApp({ databasePath: first.databasePath, directory: first.directory });

    // The collections page shows the labels in its rows; the reusable filters live on 筛选页.
    const row = await entryRow('旅行 Vlog');
    expect(within(row).getByText('YouTube')).toBeInTheDocument();
    expect(within(row).getByText('旅行')).toBeInTheDocument();
    await openFilter(user);
    await expectFilterChoice(user, '平台', 'YouTube');
    await expectFilterChoice(user, '内容标签', '#旅行');
    await expectFilterChoice(user, '平台', 'Bilibili');
  });

  it('drops an active filter when its platform label is removed', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('标题'), '留在这里');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), 'Alice');
    await user.selectOptions(
      screen.getByLabelText('平台标签'),
      screen.getByRole('option', { name: 'Bilibili' }),
    );
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('留在这里');

    await applyFilterChoice(user, '平台', 'Bilibili');
    await openLabelManager(user, '平台');
    await user.click(screen.getByRole('button', { name: '删除 Bilibili' }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: '删除 Bilibili' })).not.toBeInTheDocument(),
    );
    await showFilterPage(user);
    expect(await entryRow('留在这里')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '清除筛选' })).not.toBeInTheDocument();
  });

  it('rejects empty and duplicate platform label names', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await openLabelManager(user, '平台');
    await user.click(screen.getByRole('button', { name: '添加平台标签' }));
    expect(await screen.findByText('请输入平台标签名称。')).toBeInTheDocument();

    await user.type(screen.getByLabelText('新平台标签'), 'bilibili');
    await user.click(screen.getByRole('button', { name: '添加平台标签' }));
    expect(await screen.findByText('平台标签已存在。')).toBeInTheDocument();
    await expectFilterChoice(user, '平台', 'Bilibili');
  });

  it('keeps editing an entry after its platform label is removed', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('标题'), '保留作品');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), 'Alice');
    await user.selectOptions(
      screen.getByLabelText('平台标签'),
      screen.getByRole('option', { name: 'Bilibili' }),
    );
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('保留作品');

    await editEntry(user, '保留作品');
    await openLabelManager(user, '平台');
    await user.click(screen.getByRole('button', { name: '删除 Bilibili' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: '删除 Bilibili' })).not.toBeInTheDocument(),
    );
    await showFilterPage(user);
    const detail = await openRowDetail(user, '保留作品');
    await user.click(within(detail).getByRole('button', { name: '编辑' }));

    await user.click(screen.getByRole('button', { name: '保存修改' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: '保存修改' })).not.toBeInTheDocument(),
    );

    const row = await entryRow('保留作品');
    expect(within(row).getByText('保留作品')).toBeInTheDocument();
    expect(within(row).queryByText('Bilibili')).not.toBeInTheDocument();
  });
});

describe('content label management', () => {
  it('renames a content label everywhere it is used', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);
    await user.type(screen.getByLabelText('作者'), '标签作者');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('内容标签'), '#前端');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('标签作者');

    await openLabelManager(user, '内容');
    await user.click(screen.getByRole('button', { name: '重命名 #前端' }));
    const name = screen.getByLabelText('内容标签名称');
    await user.clear(name);
    await user.type(name, 'Web');
    await user.click(screen.getByRole('button', { name: '保存' }));

    await expectFilterChoice(user, '内容标签', '#Web');
    expect(screen.queryByRole('checkbox', { name: '#前端' })).not.toBeInTheDocument();
    // The table tag shows the bare label; the `#标签` form belongs to the input and filters.
    await showFilterPage(user);
    expect(await screen.findByRole('row', { name: /标签作者[\s\S]*Web/ })).toBeInTheDocument();
    expect(screen.queryByText('前端')).not.toBeInTheDocument();
  });

  it('deletes an unused content label but protects one still attached to an entry', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);
    await user.type(screen.getByLabelText('作者'), '标签作者');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('内容标签'), '#保留');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('标签作者');
    await openFilter(user);
    await openLabelManager(user, '内容');
    await screen.findByRole('button', { name: '删除 #保留' });
    await user.click(screen.getByRole('button', { name: '删除 #保留' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '内容标签正在使用，请先从条目中移除。',
    );
    await expectFilterChoice(user, '内容标签', '#保留');

    await editEntry(user, '标签作者');
    await openCreateForm(user);
    await user.clear(screen.getByLabelText('内容标签'));
    await user.click(screen.getByRole('button', { name: '保存修改' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: '删除 #保留' })).not.toBeInTheDocument(),
    );

    await openFilter(user);
    await user.clear(screen.getByLabelText('作者'));
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '临时标签作者');
    await openCreateForm(user);
    await user.clear(screen.getByLabelText('内容标签'));
    await openCreateForm(user);
    await user.type(screen.getByLabelText('内容标签'), '#临时');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('临时标签作者');
    await discardEntry(user, '临时标签作者');
    await user.click(screen.getByRole('button', { name: '回收站' }));
    const trash = await screen.findByRole('region', { name: '回收站项目表格' });
    const detail = await openTrashRowDetail(user, trash, '临时标签作者');
    await user.click(within(detail).getByRole('button', { name: '永久删除' }));
    const confirm = await screen.findByRole('dialog', { name: '永久删除？' });
    await user.click(within(confirm).getByRole('button', { name: '永久删除' }));
    await screen.findByText('回收站是空的。');
    // The reusable label filters and their manager live on 筛选页.
    await openFilter(user);
    await openLabelManager(user, '内容');

    const manager = await screen.findByRole('region', { name: '内容标签管理' });
    await waitFor(() => expect(within(manager).queryByText('#临时')).not.toBeInTheDocument());
    expect(within(manager).getByText('还没有内容标签。')).toBeInTheDocument();
  });
});

describe('trash and recovery', () => {
  it('moves a deleted entry to the trash and restores it', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '老番茄');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('老番茄');
    await discardEntry(user, '老番茄');

    await waitFor(() => expect(screen.queryByText('老番茄')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: '回收站' }));
    expect(await screen.findByRole('heading', { name: '回收站' })).toBeInTheDocument();
    const trash = screen.getByRole('region', { name: '回收站项目表格' });
    expect(within(trash).getByText('老番茄')).toBeInTheDocument();
    expect(within(trash).getByText('30 天')).toBeInTheDocument();

    const detail = await openTrashRowDetail(user, trash, '老番茄');
    await user.click(within(detail).getByRole('button', { name: '恢复' }));
    expect(await screen.findByText('回收站是空的。')).toBeInTheDocument();

    await openFilter(user);
    expect(await entryRow('老番茄')).toBeInTheDocument();
  });

  it('shows remaining retention and clears a trashed entry immediately', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '影视飓风');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('影视飓风');
    await discardEntry(user, '影视飓风');

    await user.click(screen.getByRole('button', { name: '回收站' }));
    const trash = await screen.findByRole('region', { name: '回收站项目表格' });
    expect(within(trash).getByText('30 天')).toBeInTheDocument();

    const detail = await openTrashRowDetail(user, trash, '影视飓风');
    await user.click(within(detail).getByRole('button', { name: '永久删除' }));
    const confirm = await screen.findByRole('dialog', { name: '永久删除？' });
    await user.click(within(confirm).getByRole('button', { name: '永久删除' }));
    expect(await screen.findByText('回收站是空的。')).toBeInTheDocument();

    await openFilter(user);
    expect(await screen.findByText('还没有收藏条目。')).toBeInTheDocument();
  });
});

describe('collection deletion', () => {
  it('explains the impact, offers both choices, and can be cancelled', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await createCollection(user, '科技', '前端');
    await openFilter(user);
    await addEntryTo(user, '组件库', 'Home / 科技 / 前端');
    await openFolders(user);
    await user.click(screen.getByRole('button', { name: '科技' }));

    await openFolderAction(user, '删除');
    const dialog = await screen.findByRole('dialog', { name: /删除.*？/ });
    expect(within(dialog).getByText('涉及 2 个收藏夹及 1 条收藏。')).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: '移入 Home' })).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: '连同收藏夹移入回收站' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Home / 科技' })).toBeInTheDocument();
    expect(await entryRow('组件库')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '前端' }));
    expect(await screen.findByRole('heading', { name: 'Home / 科技 / 前端' })).toBeInTheDocument();
  });

  it('moves entries to Home and preserves memberships outside the deleted tree', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await createCollection(user, 'Home', '生活');
    await openFilter(user);
    await user.click(screen.getByRole('checkbox', { name: 'Home' }));
    await addEntryTo(user, '老番茄', 'Home / 生活', 'Home / 科技');
    const beforeRow = await entryRow('老番茄');
    expect(rowFolderPaths(beforeRow)).toEqual(['Home / 科技', 'Home / 生活'].sort());
    await openFolders(user);
    await user.click(screen.getByRole('button', { name: '科技' }));

    await openFolderAction(user, '删除');
    const dialog = await screen.findByRole('dialog', { name: /删除.*？/ });
    await user.click(within(dialog).getByRole('radio', { name: '移入 Home' }));
    await user.click(within(dialog).getByRole('button', { name: '删除' }));

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '科技' })).not.toBeInTheDocument();
    const restoredRow = await entryRow('老番茄');
    expect(rowFolderPaths(restoredRow)).toEqual(['Home', 'Home / 生活'].sort());

    await user.click(screen.getByRole('button', { name: '生活' }));
    expect(await entryRow('老番茄')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Home' }));
    expect(await entryRow('老番茄')).toBeInTheDocument();
  });

  it('deletes an empty collection after confirmation', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '临时');
    await user.click(screen.getByRole('button', { name: '临时' }));

    await openFolderAction(user, '删除');
    const dialog = await screen.findByRole('dialog', { name: /删除.*？/ });
    expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '删除' }));

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '临时' })).not.toBeInTheDocument();
  });
});

describe('collection trash group', () => {
  it('moves a collection tree and its entries to the trash and restores both', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await createCollection(user, '科技', '前端');
    await createCollection(user, 'Home', '生活');
    await openFilter(user);
    await addEntryTo(user, '组件库', 'Home / 科技 / 前端', 'Home / 生活');
    await openFolders(user);
    await user.click(screen.getByRole('button', { name: '科技' }));

    await openFolderAction(user, '删除');
    const dialog = await screen.findByRole('dialog', { name: /删除.*？/ });
    await user.click(within(dialog).getByRole('radio', { name: '连同收藏夹移入回收站' }));
    await user.click(within(dialog).getByRole('button', { name: '删除' }));

    await screen.findByRole('heading', { name: 'Home' });
    expect(screen.queryByRole('button', { name: '科技' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '前端' })).not.toBeInTheDocument();
    expect(screen.queryByText('组件库')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '回收站' }));
    const trash = await screen.findByRole('region', { name: '回收站项目表格' });
    expect(within(trash).getByText('科技')).toBeInTheDocument();
    expect(within(trash).getByText('收藏夹删除组')).toBeInTheDocument();

    const detail = await openTrashRowDetail(user, trash, '科技');
    await user.click(within(detail).getByRole('button', { name: '恢复' }));

    expect(await screen.findByText('回收站是空的。')).toBeInTheDocument();
    await openFolders(user);
    expect(await screen.findByRole('button', { name: '科技' })).toBeInTheDocument();
    await openFilter(user);
    const restoredRow = await entryRow('组件库');
    expect(rowFolderPaths(restoredRow)).toEqual(
      expect.arrayContaining(['Home / 科技 / 前端', 'Home / 生活']),
    );

    await openFolders(user);
    await user.click(screen.getByRole('button', { name: '科技' }));
    await user.click(await screen.findByRole('button', { name: '前端' }));
    expect(await screen.findByRole('heading', { name: 'Home / 科技 / 前端' })).toBeInTheDocument();
    expect(await entryRow('组件库')).toBeInTheDocument();
  });
});

describe('trash retention', () => {
  it('purges expired trash while the app remains open and cleans up its timer', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let today = new Date('2025-01-01T00:00:00.000Z');
    const app = openApp({ now: () => today });
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '按时清理');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await discardEntry(user, '按时清理');
    await user.click(screen.getByRole('button', { name: '回收站' }));
    await screen.findByText('按时清理');
    expect(vi.getTimerCount()).toBe(2); // lifecycle refresh and download-link revocation

    today = new Date('2025-02-01T00:00:00.000Z');
    await act(() => vi.advanceTimersByTimeAsync(60 * 60 * 1000));

    expect(await screen.findByText('回收站是空的。')).toBeInTheDocument();
    app.unmount();
    expect(vi.getTimerCount()).toBe(1); // the unrelated URL revocation timer may remain
    vi.useRealTimers();
  });

  it('counts down the remaining retention across restarts', async () => {
    const user = userEvent.setup();
    let today = new Date('2025-01-01T00:00:00.000Z');
    const first = openApp({ now: () => today });
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '老番茄');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await discardEntry(user, '老番茄');

    await user.click(screen.getByRole('button', { name: '回收站' }));
    let trash = await screen.findByRole('region', { name: '回收站项目表格' });
    expect(within(trash).getByText('30 天')).toBeInTheDocument();

    first.unmount();
    first.close();
    opened = undefined;

    today = new Date('2025-01-11T00:00:00.000Z');
    openApp({ databasePath: first.databasePath, directory: first.directory, now: () => today });
    await screen.findByRole('heading', { name: 'Home' });
    await user.click(screen.getByRole('button', { name: '回收站' }));
    trash = await screen.findByRole('region', { name: '回收站项目表格' });
    expect(within(trash).getByText('20 天')).toBeInTheDocument();
  });

  it('purges trashed items once the retention window has elapsed', async () => {
    const user = userEvent.setup();
    let today = new Date('2025-01-01T00:00:00.000Z');
    const first = openApp({ now: () => today });
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '老番茄');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await discardEntry(user, '老番茄');

    first.unmount();
    first.close();
    opened = undefined;

    today = new Date('2025-02-01T00:00:00.000Z');
    openApp({ databasePath: first.databasePath, directory: first.directory, now: () => today });
    await screen.findByRole('heading', { name: 'Home' });

    await user.click(screen.getByRole('button', { name: '回收站' }));
    expect(await screen.findByText('回收站是空的。')).toBeInTheDocument();

    await openFilter(user);
    expect(await screen.findByText('还没有收藏条目。')).toBeInTheDocument();
  });
});

describe('permanent cleanup', () => {
  it('asks for confirmation before permanently clearing a trashed item', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '影视飓风');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await discardEntry(user, '影视飓风');

    await user.click(screen.getByRole('button', { name: '回收站' }));
    const trash = await screen.findByRole('region', { name: '回收站项目表格' });
    const detail = await openTrashRowDetail(user, trash, '影视飓风');
    await user.click(within(detail).getByRole('button', { name: '永久删除' }));

    const dialog = await screen.findByRole('dialog', { name: '永久删除？' });
    expect(within(dialog).getByText(/无法恢复/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '取消' }));

    expect(screen.getByRole('region', { name: '回收站项目表格' })).toBeInTheDocument();
    expect(within(trash).getByText('影视飓风')).toBeInTheDocument();

    await user.click(within(detail).getByRole('button', { name: '永久删除' }));
    const again = await screen.findByRole('dialog', { name: '永久删除？' });
    await user.click(within(again).getByRole('button', { name: '永久删除' }));

    expect(await screen.findByText('回收站是空的。')).toBeInTheDocument();
  });
});

describe('clearing the trash', () => {
  it('permanently empties the trash after confirmation', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    for (const author of ['老番茄', '影视飓风']) {
      await openCreateForm(user);
      await openCreateForm(user);
      await user.type(screen.getByLabelText('作者'), author);
      await user.click(screen.getByRole('button', { name: '保存收藏' }));
      await discardEntry(user, author);
    }

    await user.click(screen.getByRole('button', { name: '回收站' }));
    const trash = await screen.findByRole('region', { name: '回收站项目表格' });
    const clear = within(trash.parentElement!.querySelector('.toolbar')!).getByRole('button', {
      name: '清空回收站',
    });
    expect(screen.getAllByRole('button', { name: '清空回收站' })).toHaveLength(1);
    await user.click(clear);

    const dialog = await screen.findByRole('dialog', { name: '清空回收站？' });
    expect(within(dialog).getByText(/2 个项目/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '取消' }));
    expect(within(trash).getAllByRole('row')).toHaveLength(3);
    expect(await screen.findByRole('button', { name: '清空回收站' })).toBe(clear);
    await user.click(clear);
    const confirmed = await screen.findByRole('dialog', { name: '清空回收站？' });
    await user.click(within(confirmed).getByRole('button', { name: '清空回收站' }));

    expect(await screen.findByText('回收站是空的。')).toBeInTheDocument();

    await openFilter(user);
    expect(await screen.findByText('还没有收藏条目。')).toBeInTheDocument();
  });
});

describe('trash and content labels', () => {
  it('drops a content label filter while its only entry is in the trash and restores it', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '老番茄');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('内容标签'), '#美食');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('老番茄');
    await expectFilterChoice(user, '内容标签', '#美食');

    await discardEntry(user, '老番茄');
    await waitFor(() =>
      expect(screen.queryByRole('checkbox', { name: '#美食' })).not.toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: '回收站' }));
    const trash = await screen.findByRole('region', { name: '回收站项目表格' });
    const detail = await openTrashRowDetail(user, trash, '老番茄');
    await user.click(within(detail).getByRole('button', { name: '恢复' }));
    await screen.findByText('回收站是空的。');

    await openFilter(user);
    expect(await entryRow('老番茄')).toBeInTheDocument();
    await expectFilterChoice(user, '内容标签', '#美食');
  });
});

describe('trash group under a deleted collection', () => {
  it('keeps a trashed collection recoverable when its parent collection is deleted', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '生活');
    await createCollection(user, '生活', '科技');
    await createCollection(user, '科技', '前端');
    await openFilter(user);
    await addEntryTo(user, '组件库', 'Home / 生活 / 科技 / 前端');

    await openFolders(user);
    await user.click(screen.getByRole('button', { name: '科技' }));
    await openFolderAction(user, '删除');
    let dialog = await screen.findByRole('dialog', { name: /删除.*？/ });
    await user.click(within(dialog).getByRole('radio', { name: '连同收藏夹移入回收站' }));
    await user.click(within(dialog).getByRole('button', { name: '删除' }));
    await screen.findByRole('heading', { name: 'Home' });

    await user.click(screen.getByRole('button', { name: '生活' }));
    await openFolderAction(user, '删除');
    dialog = await screen.findByRole('dialog', { name: /删除.*？/ });
    await user.click(within(dialog).getByRole('button', { name: '删除' }));
    await screen.findByRole('heading', { name: 'Home' });
    expect(screen.queryByRole('button', { name: '生活' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '回收站' }));
    const trash = await screen.findByRole('region', { name: '回收站项目表格' });
    expect(within(trash).getByText('科技')).toBeInTheDocument();
    const detail = await openTrashRowDetail(user, trash, '科技');
    await user.click(within(detail).getByRole('button', { name: '恢复' }));

    expect(await screen.findByText('回收站是空的。')).toBeInTheDocument();
    await openFolders(user);
    expect(await screen.findByRole('button', { name: '科技' })).toBeInTheDocument();
    await openFilter(user);
    const restoredRow = await entryRow('组件库');
    expect(rowFolderPaths(restoredRow)).toEqual(expect.arrayContaining(['Home / 科技 / 前端']));
  });
});

describe('collection table and row detail', () => {
  async function readRows() {
    const table = await screen.findByRole('table', { name: '收藏条目' });
    return within(table).getAllByRole('row').slice(1); // the first row is the header
  }

  async function openDetailOf(user: ReturnType<typeof userEvent.setup>, name: string) {
    // Wait for the row: the list re-renders after save, so a synchronous query races it.
    await user.click(await entryRow(name));
    return screen.findByRole('region', { name: '收藏详情' });
  }

  it('keeps the primary value, platform, author, content labels, folders and saved time', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);
    await openCreateForm(user);
    await user.type(screen.getByLabelText('标题'), '一篇观察');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('网址'), 'https://example.com/notes');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '林间来信');
    await user.selectOptions(
      screen.getByLabelText('平台标签'),
      screen.getByRole('option', { name: '小红书' }),
    );
    await openCreateForm(user);
    await user.type(screen.getByLabelText('内容标签'), '#排版 #设计');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));

    const table = await screen.findByRole('table', { name: '收藏条目' });
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent?.trim());
    expect(headers).toEqual(['标题', '平台', '作者', '内容标签', '收藏夹', '保存时间']);

    const row = within(table).getByRole('row', { name: /一篇观察/ });
    expect(within(row).getByText('小红书')).toBeInTheDocument();
    expect(within(row).getByText('林间来信')).toBeInTheDocument();
    expect(within(row).getByText('排版')).toBeInTheDocument();
    expect(within(row).getByText('设计')).toBeInTheDocument();
    expect(within(row).getByText('Home')).toBeInTheDocument();
    expect(within(row).getByRole('time')).toHaveTextContent(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('falls back from a missing title to the URL and then the author, newest first', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openFilter(user);

    await openCreateForm(user);
    await user.type(screen.getByLabelText('网址'), 'https://example.com/older');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await entryRow('https://example.com/older');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '仅有作者');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await screen.findByRole('row', { name: /仅有作者/ });
    await openCreateForm(user);
    await user.type(screen.getByLabelText('标题'), '标题优先');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '标题作者');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await screen.findByRole('row', { name: /标题优先/ });

    const rows = await readRows();
    // Newest created first; the title wins over the author when both are present.
    expect(rows.map((row) => row.querySelector('th')?.textContent)).toEqual([
      '标题优先',
      '仅有作者',
      'https://example.com/older',
    ]);
    expect(within(rows[0]!).getByText('标题作者')).toBeInTheDocument();
  });

  it('shows a collection and all of its descendants, keeping every membership', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await user.click(await screen.findByRole('button', { name: '科技' }));
    await createCollection(user, '科技', '前端');
    await user.click(screen.getByRole('button', { name: 'Home' }));
    await createCollection(user, 'Home', '生活');
    await openFilter(user);
    await addEntryTo(user, '组件库作者', 'Home / 科技 / 前端', 'Home / 生活');
    await openFolders(user);

    await user.click(screen.getByRole('button', { name: '科技' }));
    let row = await screen.findByRole('row', { name: /组件库作者/ });
    expect(within(row).getByText('前端')).toBeInTheDocument();
    expect(within(row).getByText('生活')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '生活' }));
    row = await screen.findByRole('row', { name: /组件库作者/ });
    expect(within(row).getByText('前端')).toBeInTheDocument();
    expect(within(row).getByText('生活')).toBeInTheDocument();
  });

  it('opens the row detail with the keyboard and closes it with Escape', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);
    await openCreateForm(user);
    await user.type(screen.getByLabelText('网址'), 'https://example.com/keyboard');
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '键盘作者');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    const row = await screen.findByRole('row', { name: /键盘作者/ });

    row.focus();
    await user.keyboard('{Enter}');
    const detail = await screen.findByRole('region', { name: '收藏详情' });
    expect(
      within(detail).getByRole('link', { name: 'https://example.com/keyboard' }),
    ).toHaveAttribute('href', 'https://example.com/keyboard');

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: '收藏详情' })).not.toBeInTheDocument(),
    );
    expect(row).toHaveFocus();
  });

  it('opens the row detail with Space as well', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '空格作者');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    const row = await screen.findByRole('row', { name: /空格作者/ });

    row.focus();
    await user.keyboard(' ');
    expect(await screen.findByRole('region', { name: '收藏详情' })).toBeInTheDocument();
  });

  it('moves an entry to the trash from the detail pane and keeps the list reachable', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '待回收作者');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    const detail = await openDetailOf(user, '待回收作者');

    await user.click(within(detail).getByRole('button', { name: '移入回收站' }));

    await waitFor(() => expect(screen.queryByText('待回收作者')).not.toBeInTheDocument());
    expect(screen.queryByRole('region', { name: '收藏详情' })).not.toBeInTheDocument();
    expect(screen.getByRole('tree', { name: '收藏夹目录' })).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: '收藏条目' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '回收站' }));
    const trash = await screen.findByRole('region', { name: '回收站项目表格' });
    expect(within(trash).getByText('待回收作者')).toBeInTheDocument();
  });

  it('edits from the detail pane through the existing form', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '原名字');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    const detail = await openDetailOf(user, '原名字');

    await user.click(within(detail).getByRole('button', { name: '编辑' }));
    expect(screen.queryByRole('region', { name: '收藏详情' })).not.toBeInTheDocument();
    const author = screen.getByLabelText('作者');
    await user.clear(author);
    await user.type(author, '改后的名字');
    await user.click(screen.getByRole('button', { name: '保存修改' }));

    expect(await screen.findByRole('row', { name: /改后的名字/ })).toBeInTheDocument();
  });

  it('opens the shared column dialog from every table header', async () => {
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    const table = await screen.findByRole('table', { name: '收藏条目' });

    for (const label of ['标题', '平台', '作者', '内容标签', '收藏夹', '保存时间']) {
      expect(
        within(table).getByRole('button', { name: `${label}列排序与筛选` }),
      ).toBeInTheDocument();
    }
    expect(within(table).queryByRole('button', { name: '清除筛选' })).not.toBeInTheDocument();
  });
});

describe('collection tree', () => {
  it('opens a folder action menu without changing the selected folder and returns focus on close', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await user.click(await screen.findByRole('button', { name: '科技' }));

    const menuTrigger = screen.getByRole('button', { name: 'Home 操作' });
    await user.click(menuTrigger);

    const dialog = await screen.findByRole('dialog', { name: 'Home' });
    expect(screen.getByRole('button', { name: '科技' })).toHaveAttribute('aria-current', 'page');
    expect(within(dialog).getByRole('button', { name: '新建子收藏夹' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: '重命名' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Home' })).not.toBeInTheDocument(),
    );
    expect(menuTrigger).toHaveFocus();
  });

  it('protects Home from rename, move and delete actions', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await user.click(screen.getByRole('button', { name: 'Home 操作' }));
    const dialog = await screen.findByRole('dialog', { name: 'Home' });
    expect(within(dialog).getAllByRole('button')).toHaveLength(2);
    expect(within(dialog).getByRole('button', { name: '新建子收藏夹' })).toBeInTheDocument();
  });

  it('rejects a rename that collides with a sibling collection', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await createCollection(user, 'Home', '生活');
    await user.click(await screen.findByRole('button', { name: '科技' }));
    await openFolderAction(user, '重命名');
    const dialog = screen.getByRole('dialog', { name: '重命名' });
    const input = within(dialog).getByLabelText('名称');
    await user.clear(input);
    await user.type(input, '生活');
    await user.click(within(dialog).getByRole('button', { name: '保存' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('同级收藏夹已存在。');
    expect(screen.getByRole('heading', { name: 'Home / 科技' })).toBeInTheDocument();
  });

  it('expands, collapses and counts the entries of each subtree', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await createCollection(user, 'Home', '科技');
    await user.click(await screen.findByRole('button', { name: '科技' }));
    await createCollection(user, '科技', '前端');
    await openFilter(user);
    await addEntryTo(user, '组件库作者', 'Home / 科技 / 前端');
    await openFolders(user);

    const tree = screen.getByRole('tree', { name: '收藏夹目录' });
    // Both counts follow the subtree rule: 科技 has one child holding the entry, Home has it
    // through 科技 as well.
    expect(within(tree).getByRole('treeitem', { name: '科技' })).toHaveTextContent('1');
    expect(within(tree).getByRole('treeitem', { name: 'Home' })).toHaveTextContent('1');

    await user.click(within(tree).getByRole('button', { name: '收起 科技' }));
    expect(within(tree).queryByRole('button', { name: '前端' })).not.toBeInTheDocument();
    await user.click(within(tree).getByRole('button', { name: '展开 科技' }));
    expect(within(tree).getByRole('button', { name: '前端' })).toBeInTheDocument();
  });

  it('marks the selected collection and the path of its ancestors', async () => {
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);
    await createCollection(user, 'Home', '科技');
    await user.click(await screen.findByRole('button', { name: '科技' }));
    await createCollection(user, '科技', '前端');
    await user.click(await screen.findByRole('button', { name: '前端' }));

    const tree = screen.getByRole('tree', { name: '收藏夹目录' });
    expect(within(tree).getByRole('button', { name: '前端' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    // Home and 科技 are the ancestors of the selection: their path highlight is on.
    expect(within(tree).getByRole('treeitem', { name: 'Home' })).toHaveClass('onpath');
    expect(within(tree).getByRole('treeitem', { name: '科技' })).toHaveClass('onpath');
    expect(within(tree).getByRole('treeitem', { name: '前端' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});

describe('row detail placement', () => {
  const setWidth = (width: number) => {
    window.innerWidth = width;
    window.dispatchEvent(new Event('resize'));
  };

  const closeApp = () => {
    for (const view of views.splice(0)) view.unmount();
    opened?.dispose();
    opened = undefined;
  };

  async function openHomeDetail(width: number) {
    setWidth(width);
    const user = userEvent.setup();
    openApp();
    await screen.findByRole('heading', { name: 'Home' });
    await openCreateForm(user);
    await openCreateForm(user);
    await user.type(screen.getByLabelText('作者'), '布局作者');
    await user.click(screen.getByRole('button', { name: '保存收藏' }));
    await screen.findByRole('row', { name: /布局作者/ });
    await user.click(screen.getByRole('row', { name: /布局作者/ }));
    return screen.findByRole('region', { name: '收藏详情' });
  }

  it('uses a right-hand side sheet at 1080x720 and 720x520', async () => {
    for (const width of [1080, 720]) {
      const detail = await openHomeDetail(width);
      expect(detail).toHaveAttribute('data-placement', 'sheet');
      expect(detail).toHaveAttribute('data-side', 'right');
      closeApp();
    }
  });

  it('docks on the right at 1440x720', async () => {
    const detail = await openHomeDetail(1440);
    expect(detail).toHaveAttribute('data-placement', 'docked');
    expect(detail).toHaveAttribute('data-side', 'right');
  });
});
