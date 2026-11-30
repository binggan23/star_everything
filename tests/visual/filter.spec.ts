import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const PROTOTYPE_URL = process.env.VISUAL_PROTOTYPE_URL ?? 'http://127.0.0.1:5173';
const BASELINE_DIR = resolve(process.cwd(), '.visual/baseline');
const CAPTURE = process.env.VISUAL_UPDATE === '1';
const SIZES = [
  { name: '1080x720', width: 1080, height: 720 },
  { name: '720x520', width: 720, height: 520 },
  { name: '1440x720', width: 1440, height: 720 },
] as const;
const THEMES = ['dark', 'light'] as const;
const baseline = (name: string) => resolve(BASELINE_DIR, `filter-${name}.png`);

async function enterFilter(page: import('@playwright/test').Page) {
  await page.locator('.orb-hit').click();
  await page.waitForSelector('dialog.picker-box[open]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.workspace');
  await page.waitForTimeout(1600);
  await page.locator('.nav-slot .gooey-nav__item[data-gooey-index="1"]').click();
  await expect(page.getByRole('heading', { name: '筛选页' })).toBeVisible();
  await page.waitForTimeout(450);
}

async function applyTheme(page: import('@playwright/test').Page, theme: 'dark' | 'light') {
  await page.evaluate(
    (value) => document.documentElement.classList.toggle('light', value === 'light'),
    theme,
  );
}

async function openPlatformDialog(page: import('@playwright/test').Page) {
  await page.getByRole('columnheader', { name: /平台/ }).getByRole('button').click();
  await page.getByRole('dialog', { name: '平台' }).waitFor();
}

test.describe('filter page', () => {
  test.skip(
    !CAPTURE && !existsSync(BASELINE_DIR),
    `缺少本地原型基准：先运行本地原型，再执行 npm run test:visual:update -- tests/visual/filter.spec.ts。`,
  );

  if (CAPTURE) {
    test.beforeAll(async () => mkdir(BASELINE_DIR, { recursive: true }));
  }

  for (const size of SIZES) {
    for (const theme of THEMES) {
      test(`table ${size.name} ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto(CAPTURE ? PROTOTYPE_URL : '/visual.html');
        await enterFilter(page);
        await applyTheme(page, theme);
        const table = page.locator('.table-shell');
        await expect(table).toBeVisible();
        if (CAPTURE) await table.screenshot({ path: baseline(`table-${size.name}-${theme}`) });
        else await expect(table).toHaveScreenshot(`filter-table-${size.name}-${theme}.png`);
      });

      test(`column dialog ${size.name} ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto(CAPTURE ? PROTOTYPE_URL : '/visual.html');
        await enterFilter(page);
        await openPlatformDialog(page);
        await applyTheme(page, theme);
        const dialog = page.locator('dialog.filter-dialog');
        if (CAPTURE) await dialog.screenshot({ path: baseline(`dialog-${size.name}-${theme}`) });
        else await expect(dialog).toHaveScreenshot(`filter-dialog-${size.name}-${theme}.png`);
      });

      test(`left detail ${size.name} ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto(CAPTURE ? PROTOTYPE_URL : '/visual.html');
        await enterFilter(page);
        await applyTheme(page, theme);
        await page.locator('tbody tr[tabindex="0"]').first().click();
        const detail = page.locator('.detail-pane');
        await expect(detail).toBeVisible();
        if (!CAPTURE) {
          await expect(detail).toHaveAttribute('data-side', 'left');
          await expect(detail).toHaveAttribute(
            'data-placement',
            size.name === '720x520' ? 'sheet' : 'docked',
          );
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
            ),
          ).toBeLessThanOrEqual(0);
        }
        await page.waitForTimeout(350);
        if (CAPTURE) await detail.screenshot({ path: baseline(`detail-${size.name}-${theme}`) });
        else await expect(detail).toHaveScreenshot(`filter-detail-${size.name}-${theme}.png`);
      });
    }
  }

  for (const theme of THEMES) {
    test(`empty result ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1080, height: 720 });
      await page.goto(CAPTURE ? PROTOTYPE_URL : '/visual.html');
      await enterFilter(page);
      await applyTheme(page, theme);
      // The prototype reports the same "没有匹配结果" row for an unmatched query, so both
      // sides render the empty table through the same interaction.
      await page.getByRole('searchbox', { name: '搜索' }).fill('没有这条记录');
      await page.waitForTimeout(400);
      const table = page.locator('.table-shell');
      await expect(table).toBeVisible();
      await expect(page.locator('.table-shell tbody')).toContainText('没有匹配结果');
      if (CAPTURE) await table.screenshot({ path: baseline(`empty-${theme}`) });
      else await expect(table).toHaveScreenshot(`filter-empty-${theme}.png`);
    });
  }

  test('applies filters and keeps all six columns', async ({ page }) => {
    await page.setViewportSize({ width: 1080, height: 720 });
    await page.goto('/visual.html');
    await enterFilter(page);
    await openPlatformDialog(page);
    await page.getByRole('checkbox', { name: 'Bilibili' }).click();
    await page.getByRole('button', { name: '应用' }).click();
    await expect(page.getByRole('button', { name: /移除筛选：平台/ })).toBeVisible();
    await expect(page.locator('.data-table thead th')).toHaveCount(6);
  });
});
