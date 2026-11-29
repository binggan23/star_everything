import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createTestRecognizer } from '../test/support/publicPageFetcher';
import { openTestRepository } from '../test/support/testRepository';
import type { OpenTestRepositoryOptions, TestRepository } from '../test/support/testRepository';
import { App } from './App';
import { APPEARANCE_STORAGE_KEY, applySurfaceOpacity, readAppearance } from './appearance';

let opened: TestRepository | undefined;
const views: ReturnType<typeof render>[] = [];

afterEach(() => {
  for (const view of views.splice(0)) view.unmount();
  opened?.dispose();
  opened = undefined;
  window.localStorage.clear();
});

function openApp(options: OpenTestRepositoryOptions = {}) {
  opened = openTestRepository(options);
  const { recognizer } = createTestRecognizer();
  const view = render(<App repository={opened.repository} recognizer={recognizer} />);
  views.push(view);
  return { ...opened, ...view };
}

const picker = () => screen.getByRole('dialog', { name: '选择页面' });

const cardNames = () =>
  within(picker())
    .getAllByRole('group')
    .map((card) => card.getAttribute('aria-label'));

function frontCardName(): string | null {
  const front = document.querySelector('[data-front]');
  return front?.querySelector('[role="group"]')?.getAttribute('aria-label') ?? null;
}

async function expectFrontCard(name: string) {
  await waitFor(() => expect(frontCardName()).toBe(name));
}

describe('launch entry', () => {
  it('shows the Dusk ball on every launch and nothing of the workspace yet', () => {
    openApp();

    expect(screen.getByRole('button', { name: '打开页面切换器' })).toBeInTheDocument();
    expect(document.querySelector('.bg-waves .gradient-waves-container')).not.toBeNull();
    expect(screen.queryByRole('navigation', { name: '页面导航' })).not.toBeInTheDocument();
  });

  it('opens the page picker from the ball with collections first, then filter, trash and settings', async () => {
    const user = userEvent.setup();
    openApp();

    await user.click(screen.getByRole('button', { name: '打开页面切换器' }));

    expect(picker()).toBeInTheDocument();
    expect(cardNames()).toEqual(['收藏夹页', '筛选页', '回收站', '设置']);
    await expectFrontCard('收藏夹页');
  });

  it('opens the front page from its card and selects Home in the collections page', async () => {
    const user = userEvent.setup();
    openApp();

    await user.click(screen.getByRole('button', { name: '打开页面切换器' }));
    await user.click(within(picker()).getByRole('group', { name: '收藏夹页' }));

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '收藏夹页' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('dialog', { name: '选择页面' })).not.toBeInTheDocument();
  });

  it('previews each page in the active theme', async () => {
    const user = userEvent.setup();
    opened = openTestRepository();
    await opened.repository.init();
    await opened.repository.saveSettings({ theme: 'light', recognizeMetadata: true });
    const { recognizer } = createTestRecognizer();
    views.push(render(<App repository={opened.repository} recognizer={recognizer} />));
    await waitFor(() => expect(document.documentElement.classList.contains('light')).toBe(true));

    await user.click(screen.getByRole('button', { name: '打开页面切换器' }));

    const deck = document.querySelector<HTMLElement>('.card-swap');
    expect(deck?.style.getPropertyValue('--swap-tile')).toContain('#ffffff');
  });
});

describe('page picker', () => {
  it('swaps the stack with the arrow keys and opens the front card with Enter', async () => {
    const user = userEvent.setup();
    openApp();

    await user.click(screen.getByRole('button', { name: '打开页面切换器' }));
    await user.keyboard('{ArrowRight}');

    await expectFrontCard('筛选页');
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('heading', { name: '筛选页' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '筛选页' })).toHaveAttribute('aria-current', 'page');
  });

  it('moves the stack backwards and forwards again with the arrow keys', async () => {
    const user = userEvent.setup();
    openApp();

    await user.click(screen.getByRole('button', { name: '打开页面切换器' }));
    await user.keyboard('{ArrowUp}');
    await expectFrontCard('设置');
    await user.keyboard('{ArrowDown}');
    await expectFrontCard('收藏夹页');
  });

  it('reaches every workspace page from the navigation and returns to the entry ball', async () => {
    const user = userEvent.setup();
    openApp();

    await user.click(screen.getByRole('button', { name: '打开页面切换器' }));
    await user.keyboard('{Enter}');
    await screen.findByRole('heading', { name: 'Home' });

    for (const [label, heading] of [
      ['回收站', '回收站'],
      ['设置', '设置'],
      ['筛选页', '筛选页'],
      ['收藏夹页', 'Home'],
    ] as const) {
      await user.click(screen.getByRole('button', { name: label }));
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-current', 'page');
    }

    await user.click(screen.getByRole('button', { name: '回到启动球' }));
    expect(screen.getByRole('button', { name: '打开页面切换器' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: '页面导航' })).not.toBeInTheDocument();
  });
});

describe('page picker shortcut', () => {
  it('opens the same picker with Ctrl+K from a workspace page and restores focus on Escape', async () => {
    const user = userEvent.setup();
    openApp();
    await user.click(screen.getByRole('button', { name: '打开页面切换器' }));
    await user.keyboard('{Enter}');
    await screen.findByRole('heading', { name: 'Home' });

    const trigger = screen.getByRole('button', { name: '筛选页' });
    trigger.focus();
    await user.keyboard('{Control>}k{/Control}');

    expect(picker()).toBeInTheDocument();
    expect(cardNames()).toEqual(['收藏夹页', '筛选页', '回收站', '设置']);

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog', { name: '选择页面' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
  });

  it('does not intercept Ctrl+K while the user is typing', async () => {
    const user = userEvent.setup();
    openApp();
    await user.click(screen.getByRole('button', { name: '打开页面切换器' }));
    await user.keyboard('{Enter}');
    await screen.findByRole('heading', { name: 'Home' });

    // Typing must not be intercepted inside the shared entry dialog.
    await user.click(screen.getByRole('button', { name: '筛选页' }));
    await user.click(screen.getByRole('button', { name: '新增收藏' }));
    const dialog = await screen.findByRole('dialog', { name: '新增收藏' });
    const authorField = within(dialog).getByLabelText('作者');
    await user.click(authorField);
    await user.keyboard('{Control>}k{/Control}');

    expect(screen.queryByRole('dialog', { name: '选择页面' })).not.toBeInTheDocument();
    expect(dialog).toBeInTheDocument();
    expect(authorField).toHaveFocus();
  });

  it('keeps the destination page usable as soon as it is chosen', async () => {
    const user = userEvent.setup();
    openApp();

    await user.click(screen.getByRole('button', { name: '打开页面切换器' }));
    await user.keyboard('{ArrowRight}');
    await user.keyboard('{Enter}');

    // The navigation is present and can switch pages immediately; nothing waits on the
    // decorative ball transition.
    const trash = await screen.findByRole('button', { name: '回收站' });
    await user.click(trash);
    expect(await screen.findByRole('heading', { name: '回收站' })).toBeInTheDocument();
  });
});

describe('appearance preferences', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defaults to 91% opacity with full motion and reads stored preferences', () => {
    expect(readAppearance(window.localStorage)).toEqual({
      surfaceOpacity: 91,
      reducedMotion: false,
    });

    window.localStorage.setItem(
      APPEARANCE_STORAGE_KEY,
      JSON.stringify({ surfaceOpacity: 64, reducedMotion: true }),
    );
    expect(readAppearance(window.localStorage)).toEqual({
      surfaceOpacity: 64,
      reducedMotion: true,
    });

    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, '{not json');
    expect(readAppearance(window.localStorage).surfaceOpacity).toBe(91);
  });

  it('applies the opacity as --surface-alpha on the document', () => {
    applySurfaceOpacity({ surfaceOpacity: 64, reducedMotion: false });

    expect(document.documentElement.style.getPropertyValue('--surface-alpha')).toBe('0.64');
  });

  it('takes the stored reduced-motion preference into the shell', async () => {
    window.localStorage.setItem(
      APPEARANCE_STORAGE_KEY,
      JSON.stringify({ surfaceOpacity: 91, reducedMotion: true }),
    );
    const user = userEvent.setup();
    const matchMedia = vi.spyOn(window, 'matchMedia');
    openApp();

    await user.click(screen.getByRole('button', { name: '打开页面切换器' }));
    await user.click(screen.getByRole('group', { name: '收藏夹页' }));
    await screen.findByRole('heading', { name: 'Home' });

    // The app preference is the authority: the OS motion query is never consulted.
    expect(matchMedia.mock.calls.some(([query]) => query.includes('prefers-reduced-motion'))).toBe(
      false,
    );
    expect(document.documentElement.style.getPropertyValue('--surface-alpha')).toBe('0.91');
  });
});

describe('existing entry points', () => {
  it('keeps the folder tree, search, add form, trash and settings reachable from the shell', async () => {
    const user = userEvent.setup();
    openApp();

    await user.click(screen.getByRole('button', { name: '打开页面切换器' }));
    await user.keyboard('{Enter}');
    await screen.findByRole('heading', { name: 'Home' });

    // The collections page keeps the tree, the table and an add action; the search field and
    // the always-available form stay on 筛选页 until #22/#23 restyle them.
    expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: '收藏条目' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '新增收藏' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '筛选页' }));
    expect(await screen.findByRole('searchbox', { name: '搜索' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '新增收藏' }));
    const entryDialog = await screen.findByRole('dialog', { name: '新增收藏' });
    expect(within(entryDialog).getByLabelText('作者')).toBeInTheDocument();
    expect(within(entryDialog).getByRole('button', { name: '保存收藏' })).toBeInTheDocument();
    await user.click(within(entryDialog).getByRole('button', { name: '取消' }));
    await user.click(screen.getByRole('button', { name: '收藏夹页' }));

    await user.click(screen.getByRole('button', { name: '回收站' }));
    expect(await screen.findByRole('heading', { name: '回收站' })).toBeInTheDocument();
    expect(screen.getByText('回收站是空的。')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '设置' }));
    expect(await screen.findByRole('heading', { name: '设置' })).toBeInTheDocument();
  });

  it('keeps the entry screen and picker usable while data is still loading', async () => {
    const user = userEvent.setup();
    openApp();

    await user.click(screen.getByRole('button', { name: '打开页面切换器' }));
    expect(picker()).toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument();
  });
});
