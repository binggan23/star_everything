import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

/**
 * Prototype-comparison spec: the entry screen, the deck swap by drag and by arrow keys,
 * and the ball → navigation transition (mid state and end state).
 *
 * Baselines come from the finalized local prototype, never from the implementation:
 *
 *     cd ../prototype && npm run dev          # http://127.0.0.1:5173
 *     npm run test:visual:update              # capture baselines into .visual/
 *     npm run test:visual                     # compare the app under test
 *
 * Baselines, diffs and traces live in the git-ignored `.visual/` directory. When the
 * prototype or its baselines are unavailable the comparison is skipped with a reason —
 * it never passes silently.
 */

const PROTOTYPE_URL = process.env.VISUAL_PROTOTYPE_URL ?? 'http://127.0.0.1:5173';
const BASELINE_DIR = resolve(process.cwd(), '.visual/baseline');
const CAPTURE = process.env.VISUAL_UPDATE === '1';

type Scene = {
  name: string;
  /** Shared by both sides: the prototype and the app render the same structure. */
  prepare: (page: Page) => Promise<void>;
};

const settle = async (page: Page) => {
  // The Dusk waves, ball and nav run a short WebGL intro before the scene is stable.
  await page.waitForTimeout(2600);
};

const hidePrototypeBadge = async (page: Page) => {
  // The prototype carries a fixed `.proto-badge` hotspot; comparing it would be noise.
  await page.addStyleTag({ content: '.proto-badge{display:none!important}' });
};

const hideCaret = async (page: Page) => {
  await page.addStyleTag({ content: '*,*::before,*::after{caret-color:transparent!important}' });
};

async function openPicker(page: Page) {
  await page.locator('.orb-hit').click();
  await page.waitForSelector('dialog.picker-box[open]');
  await page.waitForTimeout(700);
}

const SCENES: Scene[] = [
  {
    name: 'entry',
    prepare: async (page) => {
      await hidePrototypeBadge(page);
      await hideCaret(page);
      await settle(page);
    },
  },
  {
    name: 'picker-front-collections',
    prepare: async (page) => {
      await hidePrototypeBadge(page);
      await hideCaret(page);
      await settle(page);
      await openPicker(page);
    },
  },
  {
    name: 'picker-swapped-by-arrow',
    prepare: async (page) => {
      await hidePrototypeBadge(page);
      await hideCaret(page);
      await settle(page);
      await openPicker(page);
      await page.keyboard.press('ArrowRight');
      // CardSwap settles the new front card with a spring; give it time to rest.
      await page.waitForTimeout(1000);
    },
  },
  {
    name: 'picker-swapped-by-drag',
    prepare: async (page) => {
      await hidePrototypeBadge(page);
      await hideCaret(page);
      await settle(page);
      await openPicker(page);
      const card = page.locator('.card-swap-slot[data-swap-index="0"]').first();
      const box = await card.boundingBox();
      if (box === null) throw new Error('missing front card');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      for (let step = 1; step <= 12; step++) {
        await page.mouse.move(
          box.x + box.width / 2 + step * 24,
          box.y + box.height / 2 + step * 10,
        );
      }
      await page.mouse.up();
      await page.waitForTimeout(1200);
    },
  },
  {
    name: 'workspace-navigation',
    prepare: async (page) => {
      await hidePrototypeBadge(page);
      await hideCaret(page);
      await settle(page);
      await openPicker(page);
      await page.keyboard.press('Enter');
      await page.waitForSelector('.workspace');
      await page.waitForTimeout(1600);
    },
  },
];

/** The navigation end state only: page bodies are replaced by later tickets. */
const NAV_CLIP = { x: 0, y: 0, width: 1080, height: 96 };

async function prototypeReachable(): Promise<boolean> {
  try {
    const response = await fetch(PROTOTYPE_URL, { signal: AbortSignal.timeout(3000) });
    return response.ok;
  } catch {
    return false;
  }
}

const baselinePath = (name: string) => resolve(BASELINE_DIR, `${name}.png`);

test.describe('entry, deck swap and ball→nav transition', () => {
  test.skip(
    !CAPTURE && !existsSync(BASELINE_DIR),
    `没有本地原型基准：先启动原型（cd prototype && npm run dev，${PROTOTYPE_URL}），再运行 npm run test:visual:update 生成 .visual/ 基准。`,
  );

  if (CAPTURE) {
    test.beforeAll(async () => {
      await mkdir(dirname(baselinePath('entry')), { recursive: true });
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
        await page.screenshot({
          path: baselinePath(scene.name),
          clip: scene.name === 'workspace-navigation' ? NAV_CLIP : undefined,
          fullPage: false,
        });
        return;
      }

      test.skip(
        !existsSync(baselinePath(scene.name)),
        `缺少基准 .visual/baseline/${scene.name}.png：运行 npm run test:visual:update（需本地原型）。`,
      );

      await page.goto('/visual.html');
      await scene.prepare(page);
      await expect(page).toHaveScreenshot(
        `${scene.name}.png`,
        scene.name === 'workspace-navigation' ? { clip: NAV_CLIP } : {},
      );
    });
  }
});

test.describe('transitions and WebGL', () => {
  // Baseline capture only writes prototype scenes; the app assertions run in compare mode.
  test.skip(() => CAPTURE, '基准捕获模式只生成原型场景');

  // Motion is what these tests observe: run with the OS query and the app preference both
  // asking for full motion.
  test.use({ reducedMotion: 'no-preference' });

  const MOTION_URL = '/visual.html?motion=full';

  test('the ball grows into the top navigation through a continuous mid state', async ({
    page,
  }) => {
    await page.goto(MOTION_URL);
    await settle(page);

    // Where the ball starts: the centre of the entry screen.
    const ball = await page.locator('.orb-hit').boundingBox();
    if (ball === null) throw new Error('missing entry ball');
    const ballCenterX = ball.x + ball.width / 2;

    await openPicker(page);
    await page.keyboard.press('Enter');
    await page.waitForSelector('.workspace');

    // Mid state: the ghost spans the space between the ball's origin and the navigation.
    const mid = await page.evaluate(async () => {
      const ghost = document.querySelector<HTMLElement>('.morph-ghost');
      const nav = document.querySelector<HTMLElement>('.nav-slot');
      if (ghost === null || nav === null) return null;
      for (let attempt = 0; attempt < 40; attempt++) {
        if (ghost.style.display !== 'none') {
          const box = ghost.getBoundingClientRect();
          return {
            width: box.width,
            height: box.height,
            left: box.left,
            nav: nav.getBoundingClientRect().toJSON(),
          };
        }
        await new Promise((done) => setTimeout(done, 16));
      }
      return null;
    });

    expect(
      mid,
      'the morph ghost should be on screen while the ball becomes the nav',
    ).not.toBeNull();
    expect(mid!.width).toBeGreaterThan(0);
    expect(mid!.left).toBeLessThan(ballCenterX);
    // The ghost is still travelling: wider than the ball, not yet as wide as the nav.
    expect(mid!.width).toBeGreaterThan(ball.width * 0.5);
    expect(mid!.nav.width).toBeGreaterThan(200);

    // End state: the navigation is in place and immediately usable.
    await expect(page.locator('.nav-slot .gooey-nav')).toBeVisible();
    await expect(page.locator('.morph-ghost')).toBeHidden();
    await page.getByRole('button', { name: '筛选页' }).click();
    await expect(page.getByRole('heading', { name: '筛选页' })).toBeVisible();

    // Returning to the entry screen brings the ball back.
    await page.getByRole('button', { name: '回到启动球' }).click();
    await expect(page.locator('.orb-hit')).toBeVisible();
    await expect(page.locator('.workspace')).toHaveCount(0);
  });

  test('the Dusk waves render and animate in WebGL', async ({ page }) => {
    await page.goto(MOTION_URL);
    await settle(page);

    const canvas = page.locator('.bg-waves canvas');
    await expect(canvas).toHaveCount(1);
    const box = await canvas.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(100);
    expect(box?.height ?? 0).toBeGreaterThan(100);

    // A blank or failed context leaves the region static; two samples must differ.
    const first = await page.locator('.bg-waves').screenshot();
    await page.waitForTimeout(500);
    const second = await page.locator('.bg-waves').screenshot();
    expect(Buffer.compare(first, second)).not.toBe(0);
  });

  test('the deck reports its front card and swaps with arrow keys', async ({ page }) => {
    await page.goto(MOTION_URL);
    await settle(page);
    await openPicker(page);

    const frontName = async () =>
      page
        .locator('.card-swap-slot[data-front]')
        .first()
        .evaluate((slot) => {
          const card = slot.querySelector('[aria-label]');
          return card?.getAttribute('aria-label') ?? null;
        });

    expect(await frontName()).toBe('收藏夹页');
    await page.keyboard.press('ArrowRight');
    await expect.poll(frontName, { timeout: 5000 }).toBe('筛选页');
    await page.keyboard.press('ArrowUp');
    await expect.poll(frontName, { timeout: 5000 }).toBe('收藏夹页');
  });
});
