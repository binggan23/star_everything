import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { TrashItem } from '../../data/collectionRepository';
import { TrashPage } from './TrashPage';

const items: TrashItem[] = [
  {
    id: 'trash-group',
    kind: 'collection',
    label: '旧版灵感',
    deletedAt: '2026-06-05T00:00:00.000Z',
    retentionDays: 12,
    entryCount: 2,
    folderCount: 1,
  },
];

function setup() {
  const callbacks = { restore: vi.fn(), purge: vi.fn(), clear: vi.fn() };
  const view = render(
    <TrashPage
      items={items}
      reducedMotion
      onRestore={callbacks.restore}
      onPurge={callbacks.purge}
      onClearAll={callbacks.clear}
    />,
  );
  return { ...callbacks, ...view };
}

describe('trash page', () => {
  it('shows trash-only columns, searches items and opens a keyboard detail', async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.getByRole('columnheader', { name: /名称/ })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /剩余天数/ })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /收藏夹/ })).not.toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: '搜索回收站' }), 'nomatch');
    expect(screen.getByText('没有匹配结果。')).toBeInTheDocument();
    await user.clear(screen.getByRole('searchbox', { name: '搜索回收站' }));
    const row = screen.getByRole('row', { name: /旧版灵感/ });
    row.focus();
    await user.keyboard('{Enter}');
    const detail = await screen.findByRole('region', { name: '回收站项目详情' });
    expect(within(detail).getByText('12 天')).toBeInTheDocument();
    expect(within(detail).getByRole('button', { name: '恢复' })).toBeInTheDocument();
  });

  it('requires confirmation before clearing trash and leaves data alone on cancel', async () => {
    const user = userEvent.setup();
    const { clear } = setup();
    const clearButtons = screen.getAllByRole('button', { name: '清空回收站' });
    expect(clearButtons).toHaveLength(1);
    await user.click(clearButtons[0]!);
    const dialog = await screen.findByRole('dialog', { name: '清空回收站？' });
    expect(clear).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: '取消' }));
    expect(clear).not.toHaveBeenCalled();
    expect(screen.getByRole('row', { name: /旧版灵感/ })).toBeInTheDocument();
  });
});
