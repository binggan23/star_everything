import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

/**
 * Appearance scenes: the two Dusk palettes, the panel-opacity range (55/91/100) and the
 * app-controlled reduced-motion state, compared against prototype-captured baselines.
 *
 * Baselines come from the finalized local prototype, never from the implementation:
 *
 *     cd ../prototype && npm run dev          # http://127.0.0.1:5173
 *     npm run test:visual:update              # capture baselines into .visual/
 *     npm run test:visual                     # compare the app under test
 *
 * The appearance controls are the same in both apps (主题 segmented control, 面板透明度
 * slider, 减少动效 checkbox), so a scene prepares each side through the user's own path.
 * Images stay in the git-ignored `.visual/` directory.
 */

const PROTOTYPE_URL = process.env.VISUAL_PROTOTYPE_URL ?? 'http://127.0.0.1:5173';
const BASELINE_DIR = resolve(process.cwd(), '.visual/baseline');
const CAPTURE = process.env.VISUAL_UPDATE === '1';

/**
 * The appearance group is the whole comparison target for this ticket: the other groups
 * (#26) still differ from the prototype until they are rebuilt, so the clip is measured
 * from the appearance section itself instead of a fixed rectangle.
 */
const appearanceSection = (page: Page) => page.locator('.setting-section').first();

type Theme = '系统' | '浅色' | '深色';

type Scene = {
  name: string;
  theme: Theme;
  opacity: number;
  reducedMotion: boolean;
  /** Both apps mount on the entry screen; every scene needs the same route there. */
  prepare: (page: Page) => Promise<void>;
};

const settle = async (page: Page) => {
  // The Dusk waves, ball and nav run a short WebGL intro before the scene is stable.
  await page.waitForTimeout(2600);
};

const hidePrototypeBadge = async (page: Page) => {
  await page.addStyleTag({ content: '.proto-badge{display:none!important}' });
};

const hideCaret = async (page: Page) => {
  await page.addStyleTag({ content: '*,*::before,*::after{caret-color:transparent!important}' });
};

/** Theme segments: the prototype offers buttons, the app offers labelled radios. */
async function chooseTheme(page: Page, theme: Theme) {
  const radio = page.getByRole('radio', { name: theme });
  if ((await radio.count()) > 0) await radio.click();
  else await page.getByRole('button', { name: theme, exact: true }).click();
  await page.waitForTimeout(900);
}

async function setOpacity(page: Page, opacity: number) {
  const slider = page.getByRole('slider', { name: '面板透明度' });
  await slider.focus();
  for (let attempt = 0; attempt < 200; attempt++) {
    const now = Number(await slider.getAttribute('aria-valuenow'));
    if (now === opacity) break;
    await page.keyboard.press(now < opacity ? 'ArrowUp' : 'ArrowDown');
  }
  await expect(slider).toHaveAttribute('aria-valuenow', String(opacity));
  await page.waitForTimeout(700);
}

async function setReducedMotion(page: Page, reduced: boolean) {
  const toggle = page.getByRole('checkbox', { name: '减少动效' });
  // The control is the scene's input: switch it until it reports the wanted state.
  for (let attempt = 0; attempt < 3; attempt++) {
    if ((await toggle.getAttribute('aria-checked')) === String(reduced)) break;
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-checked', String(reduced));
  await page.waitForTimeout(400);
}

async function openSettings(page: Page) {
  await settle(page);
  await hidePrototypeBadge(page);
  await hideCaret(page);
  await page.locator('.orb-hit').click();
  await page.waitForSelector('dialog.picker-box[open]');
  await page.waitForTimeout(700);
  // The deck order is fixed — 收藏夹页, 筛选页, 回收站, 设置 — so three swaps reach the last
  // card in both apps without depending on the accessible card names the prototype lacks.
  for (let swap = 0; swap < 3; swap++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(900);
  }
  await page.keyboard.press('Enter');
  await page.waitForSelector('.workspace');
  await page.waitForTimeout(1400);
  await expect(page.getByRole('heading', { name: '设置' })).toBeVisible();
}

async function applyAppearance(page: Page, scene: Scene) {
  await chooseTheme(page, scene.theme);
  await setOpacity(page, scene.opacity);
  await setReducedMotion(page, scene.reducedMotion);
}

const SCENES: Scene[] = [
  {
    name: 'settings-dark',
    theme: '深色',
    opacity: 91,
    reducedMotion: false,
    prepare: openSettings,
  },
  {
    name: 'settings-light',
    theme: '浅色',
    opacity: 91,
    reducedMotion: false,
    prepare: openSettings,
  },
  {
    name: 'settings-system-dark',
    theme: '系统',
    opacity: 91,
    reducedMotion: false,
    prepare: openSettings,
  },
  {
    name: 'settings-opacity-55',
    theme: '深色',
    opacity: 55,
    reducedMotion: false,
    prepare: openSettings,
  },
  {
    name: 'settings-opacity-100',
    theme: '深色',
    opacity: 100,
    reducedMotion: false,
    prepare: openSettings,
  },
  {
    name: 'settings-reduced',
    theme: '深色',
    opacity: 91,
    reducedMotion: true,
    prepare: openSettings,
  },
  {
    name: 'settings-light-opacity-55',
    theme: '浅色',
    opacity: 55,
    reducedMotion: false,
    prepare: openSettings,
  },
];

async function prototypeReachable(): Promise<boolean> {
  try {
    const response = await fetch(PROTOTYPE_URL, { signal: AbortSignal.timeout(3000) });
    return response.ok;
  } catch {
    return false;
  }
}

const baselinePath = (name: string) => resolve(BASELINE_DIR, `${name}.png`);

test.describe('appearance settings', () => {
  test.skip(
    !CAPTURE && !existsSync(BASELINE_DIR),
    `没有本地原型基准：先启动原型（cd prototype && npm run dev，${PROTOTYPE_URL}），再运行 npm run test:visual:update 生成 .visual/ 基准。`,
  );

  if (CAPTURE) {
    test.beforeAll(async () => {
      await mkdir(dirname(baselinePath('settings-dark')), { recursive: true });
    });
  }

  for (const scene of SCENES) {
    test(`${scene.name}${CAPTURE ? ' (capture from prototype)' : ''}`, async ({ page }) => {
      if (CAPTURE) {
        test.skip(
          !(await prototypeReachable()),
          `本地原型不可用（${PROTOTYPE_URL}）：请先在 prototype 目录运行 npm run dev。`,
        );
        await page.goto(PROTOTYPE_URL);
        await scene.prepare(page);
        await applyAppearance(page, scene);
        // The section itself is the target: no fixed rectangle to drift with the layout.
        await appearanceSection(page).screenshot({ path: baselinePath(scene.name) });
        return;
      }

      test.skip(
        !existsSync(baselinePath(scene.name)),
        `缺少基准 .visual/baseline/${scene.name}.png：运行 npm run test:visual:update（需本地原型）。`,
      );

      await page.goto('/visual.html');
      await scene.prepare(page);
      await applyAppearance(page, scene);
      // The section is translucent, so a static background behind it is what makes the
      // opacity difference visible; both sides capture it the same way.
      await expect(appearanceSection(page)).toHaveScreenshot(`${scene.name}.png`);
    });
  }
});

test.describe('appearance behaviour', () => {
  test.skip(() => CAPTURE, '基准捕获模式只生成原型场景');

  /** Palettes are observed on the live DOM, not from a screenshot. */
  test('the resolved theme reaches the document and the panels', async ({ page }) => {
    await page.goto('/visual.html');
    await openSettings(page);

    await chooseTheme(page, '浅色');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('html')).toHaveClass(/light/);
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');

    await chooseTheme(page, '深色');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('html')).not.toHaveClass(/light/);
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  });

  test('the panel opacity reaches every surface through --surface-alpha', async ({ page }) => {
    await page.goto('/visual.html');
    await openSettings(page);

    for (const opacity of [55, 91, 100] as const) {
      await setOpacity(page, opacity);
      const alpha = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--surface-alpha').trim(),
      );
      expect(Number(alpha)).toBeCloseTo(opacity / 100, 2);
      // The section itself is translucent: its computed background carries the alpha,
      // as `rgba(r, g, b, a)` or `color(srgb r g b / a)` depending on the engine.
      const background = await appearanceSection(page).evaluate(
        (node) => getComputedStyle(node).backgroundColor,
      );
      const parts = background.match(/[\d.]+/g) ?? [];
      // `rgba(20, 16, 33, 0.55)` carries the alpha last; an opaque surface reports plain
      // `rgb(20, 16, 33)`, which the engine treats as alpha 1.
      const applied = parts.length >= 4 ? Number(parts[parts.length - 1]) : 1;
      expect(applied, `section background ${background}`).toBeCloseTo(opacity / 100, 1);
    }
  });

  test('the app switch drives motion in both directions, whatever the OS asks', async ({
    page,
  }) => {
    // The browser profile asks for reduced motion; the app switch must still win.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/visual.html');
    await openSettings(page);

    await setReducedMotion(page, false);
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'full');

    // The waves are a WebGL canvas: sample composite frames instead of reading back the
    // buffer after presentation, and treat "changed" as "still animating".
    const waves = page.locator('.bg-waves');
    const frameChanges = async (gap: number) => {
      const before = await waves.screenshot();
      await page.waitForTimeout(gap);
      return Buffer.compare(before, await waves.screenshot()) !== 0;
    };

    await expect
      .poll(() => frameChanges(500), {
        timeout: 10_000,
        message: 'the Dusk waves keep animating while the app asks for full motion',
      })
      .toBe(true);

    await setReducedMotion(page, true);
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
    // The shader stops advancing after a couple of quiet frames; let it settle first.
    await expect
      .poll(() => frameChanges(500), {
        timeout: 15_000,
        message: 'the Dusk waves freeze under the app switch',
      })
      .toBe(false);
  });

  test('reduced motion skips the ball transition while the navigation stays usable', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/visual.html?motion=full');
    await settle(page);
    await page.locator('.orb-hit').click();
    await page.waitForSelector('dialog.picker-box[open]');
    await page.waitForTimeout(700);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.workspace');

    await page.getByRole('button', { name: '设置' }).click();
    await page.getByRole('checkbox', { name: '减少动效' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');

    await page.getByRole('button', { name: '回到启动球' }).click();
    await expect(page.locator('.orb-hit')).toBeVisible();
    await page.locator('.orb-hit').click();
    await page.waitForSelector('dialog.picker-box[open]');
    await page.waitForTimeout(500);

    // Enter the front card: no ghost is ever shown, and the page is usable immediately.
    const ghostSeen = page.evaluate(async () => {
      const ghost = document.querySelector<HTMLElement>('.morph-ghost');
      for (let frame = 0; frame < 40; frame++) {
        if (ghost !== null && ghost.style.display === 'block') return true;
        await new Promise((done) => requestAnimationFrame(done));
      }
      return false;
    });
    await page.keyboard.press('Enter');
    await expect(ghostSeen).resolves.toBe(false);
    await expect(page.locator('.workspace')).toBeVisible();
    await page.getByRole('button', { name: '筛选页' }).click();
    await expect(page.getByRole('heading', { name: '筛选页' })).toBeVisible();
  });
});
