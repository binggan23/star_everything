import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { enterWorkspace } from '../test/enterWorkspace';
import { createTestRecognizer } from '../test/support/publicPageFetcher';
import { openTestRepository } from '../test/support/testRepository';
import { ActionDialog } from '../components/ActionDialog';
import { App } from './App';
import { ConfirmDialog } from './ConfirmDialog';

const databases: ReturnType<typeof openTestRepository>[] = [];
const views: ReturnType<typeof render>[] = [];

afterEach(() => {
  for (const view of views.splice(0)) view.unmount();
  for (const database of databases.splice(0)) database.dispose();
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-motion');
});

describe('dialog motion follows the app switch', () => {
  it('marks a confirmation dialog as motion-reduced when the app asks for it', () => {
    render(
      <ConfirmDialog
        title="清空回收站？"
        confirmLabel="清空"
        reducedMotion
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    );

    expect(screen.getByRole('dialog')).toHaveAttribute('data-reduced-motion', 'true');
  });

  it('leaves the entrance animation on when motion is full', () => {
    render(
      <ConfirmDialog
        title="清空回收站？"
        confirmLabel="清空"
        reducedMotion={false}
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    );

    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-reduced-motion');
  });

  it('keeps the shared form dialog opt-in and forwards the switch to its buttons', () => {
    render(
      <ActionDialog
        action={{
          title: '新建收藏夹',
          body: null,
          submit: () => {},
          reducedMotion: true,
        }}
        onClose={() => {}}
      />,
    );

    expect(screen.getByRole('dialog')).toHaveAttribute('data-reduced-motion', 'true');
  });
});

describe('panels take the switch from the app, not the OS', () => {
  it('opens every confirmation without its entrance animation once 减少动效 is on', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      'star-everything.appearance',
      JSON.stringify({ surfaceOpacity: 91, reducedMotion: true }),
    );
    const database = openTestRepository();
    databases.push(database);
    await database.repository.init();
    const seeded = await database.repository.createEntry({
      title: '',
      url: '',
      author: '待清除的作者',
      platformLabelId: '',
      contentLabels: '',
      folderIds: ['home'],
    });
    if (!seeded.ok) throw new Error('Could not seed the trash entry');
    await database.repository.deleteEntry(seeded.entry.id);
    const view = render(
      <App repository={database.repository} recognizer={createTestRecognizer().recognizer} />,
    );
    views.push(view);
    enterWorkspace();
    await screen.findByRole('heading', { name: 'Home' });

    // Backup replacement confirmation, reached from the settings page. Home cannot be
    // deleted, so a sub-collection is created first.
    await user.click(screen.getByRole('button', { name: 'Home' }));
    await user.click(await screen.findByRole('button', { name: '新增收藏夹' }));
    await user.type(screen.getByLabelText('名称'), '待删除');
    await user.click(screen.getByRole('button', { name: '创建' }));
    await user.click(await screen.findByRole('button', { name: '待删除' }));
    await user.click(await screen.findByRole('button', { name: '待删除 操作' }));
    await user.click(
      within(await screen.findByRole('dialog', { name: '待删除' })).getByRole('button', {
        name: '删除',
      }),
    );
    const deletion = await screen.findByRole('dialog', { name: /删除.*？/ });
    expect(deletion).toHaveAttribute('data-reduced-motion', 'true');
    await user.click(within(deletion).getByRole('button', { name: '取消' }));

    // Trash cleanup confirmation, reached from the trash page.
    await user.click(screen.getByRole('button', { name: '回收站' }));
    await screen.findByRole('heading', { name: '回收站' });
    const trash = await screen.findByRole('region', { name: '回收站项目表格' });
    const clear = within(trash.parentElement!.querySelector('.toolbar')!).getByRole('button', {
      name: '清空回收站',
    });
    expect(screen.getAllByRole('button', { name: '清空回收站' })).toHaveLength(1);
    await user.click(clear);
    const purge = await screen.findByRole('dialog', { name: '清空回收站？' });
    expect(purge).toHaveAttribute('data-reduced-motion', 'true');
  });
});
