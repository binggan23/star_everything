import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const PROTOTYPE_URL = process.env.VISUAL_PROTOTYPE_URL ?? 'http://127.0.0.1:5173';
const BASELINE_DIR = resolve(process.cwd(), '.visual/baseline');
const CAPTURE = process.env.VISUAL_UPDATE === '1';
const baselinePath = (name: string) => resolve(BASELINE_DIR, `${name}.png`);

async function openSettings(page: import('@playwright/test').Page) {
  await page.waitForTimeout(1800);
  await page.locator('.orb-hit').click();
  await page.waitForSelector('dialog.picker-box[open]');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(700);
  }
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: '设置' })).toBeVisible();
}

async function chooseTheme(page: import('@playwright/test').Page, theme: '浅色' | '深色') {
  const radio = page.getByRole('radio', { name: theme });
  if (await radio.count()) await radio.click();
  else await page.getByRole('button', { name: theme, exact: true }).click();
  await page.waitForTimeout(300);
}

for (const theme of ['深色', '浅色'] as const) {
  const scene = `settings-groups-${theme === '浅色' ? 'light' : 'dark'}`;
  test(`${scene}${CAPTURE ? ' (prototype baseline)' : ''}`, async ({ page }) => {
    test.skip(
      CAPTURE &&
        !(await fetch(PROTOTYPE_URL, { signal: AbortSignal.timeout(3000) })
          .then((response) => response.ok)
          .catch(() => false)),
      `本地原型不可用：${PROTOTYPE_URL}`,
    );
    if (!CAPTURE) test.skip(!existsSync(baselinePath(scene)), `缺少 ${scene} 原型基准`);
    if (CAPTURE) await mkdir(BASELINE_DIR, { recursive: true });

    await page.setViewportSize({ width: 1080, height: 720 });
    await page.goto(CAPTURE ? PROTOTYPE_URL : '/visual.html');
    await openSettings(page);
    await chooseTheme(page, theme);

    if (CAPTURE) {
      await page
        .locator('.setting-section')
        .first()
        .screenshot({ path: baselinePath(scene) });
    } else {
      await expect(page.locator('.setting-section').first()).toHaveScreenshot(`${scene}.png`);
      for (const group of ['外观', '识别', '标签', '数据', '回收站']) {
        await expect(page.getByRole('heading', { name: group })).toBeVisible();
      }
    }
  });
}

test('settings actions remain reachable by native scrolling at 720×520', async ({ page }) => {
  test.setTimeout(50_000);
  test.skip(CAPTURE, '只在正式 UI 验证设置滚动和数据确认');
  await page.addInitScript(() => {
    const createObjectURL = URL.createObjectURL.bind(URL);
    (window as Window & { __backupUrl?: string }).__backupUrl = undefined;
    URL.createObjectURL = (blob) => {
      const url = createObjectURL(blob);
      (window as Window & { __backupUrl?: string }).__backupUrl = url;
      return url;
    };
  });
  await page.setViewportSize({ width: 720, height: 520 });
  await page.goto('/visual.html');
  await openSettings(page);

  const content = page.locator('.settings-content');
  await expect(content).toHaveCSS('overflow-y', 'auto');
  for (const action of ['启用元数据识别', '管理平台标签', '导出 JSON 备份', '打开回收站']) {
    const control = page.getByRole(action === '启用元数据识别' ? 'checkbox' : 'button', {
      name: action,
    });
    await control.scrollIntoViewIfNeeded();
    await expect(control).toBeVisible();
  }

  const data = {
    settings: { theme: 'system', recognizeMetadata: true },
    platform_labels: [],
    content_labels: [],
    trash_groups: [],
    folders: [
      {
        id: 'home',
        name: 'Home',
        created_at: '2020-01-01T00:00:00.000Z',
        parent_id: null,
        trash_group_id: null,
      },
    ],
    entries: [],
    entry_folders: [],
    entry_content_labels: [],
  };
  const backupText = JSON.stringify({
    format: 'star-everything-backup',
    version: 1,
    data,
    sha256: createHash('sha256').update(JSON.stringify(data)).digest('hex'),
  });
  await page.getByLabel('备份文件').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(backupText),
  });
  await page.getByRole('button', { name: '替换导入' }).click();
  await expect(page.getByRole('dialog', { name: '替换本机数据？' })).toBeVisible();
  await expect(page.getByRole('button', { name: '确认替换' })).toBeVisible();
});
