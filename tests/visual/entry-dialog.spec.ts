import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const PROTOTYPE_URL = process.env.VISUAL_PROTOTYPE_URL ?? 'http://127.0.0.1:5173';
const BASELINE_DIR = resolve(process.cwd(), '.visual/baseline');
const CAPTURE = process.env.VISUAL_UPDATE === '1';
const baseline = (name: string) => resolve(BASELINE_DIR, `${name}.png`);

async function reachable() {
  try {
    return (await fetch(PROTOTYPE_URL, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

async function enterCollections(page: import('@playwright/test').Page) {
  await page.addStyleTag({
    content:
      '*,*::before,*::after{caret-color:transparent!important}.proto-badge{display:none!important}',
  });
  await page.locator('.orb-hit').click();
  await page.waitForSelector('dialog.picker-box[open]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.collection-layout');
  await page.waitForTimeout(900);
}

async function useReducedMotionPrototype(page: import('@playwright/test').Page) {
  await page.getByRole('link', { name: '设置' }).click();
  const reducedMotion = page.getByRole('checkbox', { name: '减少动效' });
  if ((await reducedMotion.getAttribute('aria-checked')) !== 'true') await reducedMotion.click();
  await page.getByRole('link', { name: '收藏夹页' }).click();
}

async function setTheme(page: import('@playwright/test').Page, light: boolean) {
  await page.evaluate(
    (isLight) => document.documentElement.classList.toggle('light', isLight),
    light,
  );
  await page.waitForTimeout(250);
}

test.describe('shared entry dialog prototype comparison', () => {
  test.skip(
    !CAPTURE && !existsSync(BASELINE_DIR),
    '缺少本地原型基准：启动 prototype 后运行 npm run test:visual:update -- tests/visual/entry-dialog.spec.ts。',
  );

  test.beforeAll(async () => {
    if (CAPTURE) await mkdir(BASELINE_DIR, { recursive: true });
  });

  for (const theme of ['dark', 'light'] as const) {
    test(`create dialog with outer LaserFlow (${theme})`, async ({ page }) => {
      if (CAPTURE) {
        test.skip(!(await reachable()), `本地原型不可用：${PROTOTYPE_URL}`);
        await page.goto(PROTOTYPE_URL);
      } else {
        test.skip(!existsSync(baseline(`entry-dialog-create-${theme}`)), '缺少原型截图基准。');
        await page.goto('/visual.html');
      }
      await enterCollections(page);
      if (CAPTURE) await useReducedMotionPrototype(page);
      await setTheme(page, theme === 'light');
      await page.getByRole('button', { name: '新增收藏', exact: true }).click();
      const dialog = page.locator('dialog[open]');
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('.laser-wrap')).toBeVisible();
      await expect(dialog.locator('.ftree')).toBeVisible();
      if (CAPTURE) {
        await dialog.screenshot({ path: baseline(`entry-dialog-create-${theme}`) });
      } else {
        await expect(dialog).toHaveScreenshot(`entry-dialog-create-${theme}.png`);
      }
    });
  }

  test('edit dialog has no glow and its footer remains keyboard reachable at 720×520', async ({
    page,
  }) => {
    if (CAPTURE) {
      test.skip(!(await reachable()), `本地原型不可用：${PROTOTYPE_URL}`);
      await page.goto(PROTOTYPE_URL);
    } else {
      test.skip(!existsSync(baseline('entry-dialog-edit')), '缺少原型截图基准。');
      await page.goto('/visual.html');
    }
    await page.setViewportSize({ width: 720, height: 520 });
    await enterCollections(page);
    await page.locator('tbody tr[tabindex="0"]').first().click();
    await page.getByRole('button', { name: '编辑' }).click();
    const dialog = page.locator('dialog[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.laser-wrap')).toHaveCount(0);

    const fields = dialog.locator('input:not([type="checkbox"]), textarea, select');
    const save = dialog.locator('.dialog-actions button[type="submit"]');
    await fields.first().focus();
    for (let index = 0; index < 50; index++) {
      if (await save.evaluate((element) => element === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(save).toBeFocused();
    await expect(save).toBeInViewport();

    if (CAPTURE) {
      await dialog.screenshot({ path: baseline('entry-dialog-edit') });
    } else {
      await expect(dialog).toHaveScreenshot('entry-dialog-edit.png');
    }
  });
});
