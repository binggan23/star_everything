import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const PROTOTYPE_URL = process.env.VISUAL_PROTOTYPE_URL ?? 'http://127.0.0.1:5173';
const CAPTURE = process.env.VISUAL_UPDATE === '1';
const BASELINE_DIR = resolve(process.cwd(), '.visual/baseline');
const baseline = (scene: string, theme: string) => `${scene}-${theme}.png`;

async function openCollections(page: import('@playwright/test').Page) {
  await page.goto(CAPTURE ? PROTOTYPE_URL : '/visual.html');
  if (CAPTURE) await page.addStyleTag({ content: '.proto-badge{display:none!important}' });
  await page.locator('.orb-hit').click();
  await page.waitForSelector('dialog.picker-box[open]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.collection-layout');
  await page.waitForTimeout(900);
}

async function chooseTheme(page: import('@playwright/test').Page, theme: 'dark' | 'light') {
  await page.evaluate(
    (value) => document.documentElement.classList.toggle('light', value === 'light'),
    theme,
  );
}

async function openWorkMenu(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: '工作 操作' }).click();
  await expect(page.locator('dialog[open]')).toBeVisible();
}

async function captureDialog(
  page: import('@playwright/test').Page,
  scene: string,
  theme: 'dark' | 'light',
) {
  const dialog = page.locator('dialog[open]').filter({ has: page.locator('.dialog-head') });
  await expect(dialog).toBeVisible();
  if (CAPTURE) {
    await dialog.screenshot({ path: resolve(BASELINE_DIR, baseline(scene, theme)) });
  } else {
    // Keep screenshot dimensions exact; a small per-pixel allowance covers shader and font rasterization noise.
    await expect(dialog).toHaveScreenshot(baseline(scene, theme), {
      maxDiffPixelRatio: 0.035,
    });
  }
}

test.describe('collection folder management visual scenes', () => {
  test.skip(
    !CAPTURE && !existsSync(BASELINE_DIR),
    '缺少原型基准，请先启动本地 prototype 并运行 npm run test:visual:update -- tests/visual/folders.spec.ts。',
  );

  for (const theme of ['dark', 'light'] as const) {
    test(`folder row menu ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1080, height: 720 });
      await openCollections(page);
      await chooseTheme(page, theme);
      await openWorkMenu(page);
      await captureDialog(page, 'folder-menu', theme);
      if (!CAPTURE) {
        await expect(page.getByRole('button', { name: 'Home', exact: true })).toHaveAttribute(
          'aria-current',
          'page',
        );
        await expect(page.getByRole('button', { name: '重命名' })).toBeVisible();
      }
    });

    for (const [scene, action, name] of [
      ['folder-create', /新建子收藏夹|新增收藏夹/, '新建子收藏夹'],
      ['folder-rename', /重命名/, '重命名'],
      ['folder-move', /移动/, '移动'],
      ['folder-delete', /删除/, '删除'],
    ] as const) {
      test(`${scene} ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width: 1080, height: 720 });
        await openCollections(page);
        await chooseTheme(page, theme);
        await openWorkMenu(page);
        const menu = page.locator('dialog[open]');
        await menu.getByRole('button', { name: action }).click();
        if (scene === 'folder-delete') {
          await expect(page.locator('dialog[open]')).toContainText('收藏夹及');
          if (!CAPTURE) {
            await expect(page.getByRole('radio', { name: '移入 Home' })).toBeVisible();
            await expect(page.getByRole('radio', { name: '连同收藏夹移入回收站' })).toBeVisible();
          }
        } else if (scene === 'folder-create' || scene === 'folder-rename') {
          await expect(page.getByLabel('名称')).toBeVisible();
        } else {
          await expect(page.getByLabel(CAPTURE ? '移至' : '移动到')).toBeVisible();
          if (!CAPTURE)
            await expect(page.getByRole('option', { name: /Home \/ 工作/ })).toHaveCount(0);
        }
        await captureDialog(page, scene, theme);
        if (scene === 'folder-delete') {
          await page.getByText('连同收藏夹移入回收站').click();
          await captureDialog(page, 'folder-delete-trash', theme);
        }
      });
    }
  }

  test('tree and modal contents remain reachable in a narrow, short window', async ({ page }) => {
    test.skip(CAPTURE, '只在实现端验证窄窗口布局');
    await page.setViewportSize({ width: 720, height: 520 });
    await openCollections(page);
    await openWorkMenu(page);
    const create = page.getByRole('button', { name: '新建子收藏夹' });
    await create.focus();
    await page.keyboard.press('Enter');
    const dialog = page.locator('dialog[open]');
    await expect(dialog.getByLabel('名称')).toBeVisible();
    await dialog.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(dialog.getByRole('button', { name: '创建' })).toBeVisible();
  });
});
