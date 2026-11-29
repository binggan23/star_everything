import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

/**
 * Prototype-comparison spec for the collections page: the six-column table, the folder tree
 * and the row detail — as a right-hand side sheet at 1080x720 and 720x520, docked in the
 * page grid at 1440x720 (`docs/srsV0.1.1.md` §11), in both themes.
 *
 * Baselines come from the finalized local prototype, never from the implementation:
 *
 *     cd ../prototype && npm run dev          # http://127.0.0.1:5173
 *     npm run test:visual:update              # capture baselines into .visual/
 *     npm run test:visual -- collections.spec.ts
 *
 * Baselines, diffs and traces live in the git-ignored `.visual/` directory, so no image is
 * ever committed. When the prototype or its baselines are unavailable the comparison is
 * skipped with an explicit reason — it never passes silently.
 *
 * The comparison captures the three surfaces both sides genuinely share (`.table-shell`,
 * `.tree-panel`, `.detail-pane`) rather than the whole page: until #22 moves search and the
 * label filters into the table toolbar and #23 moves the entry form into the shared dialog,
 * the app still carries the V1 query form above the grid, so a full-page shot would compare
 * scaffolding rather than the work under test.
 */

const PROTOTYPE_URL = process.env.VISUAL_PROTOTYPE_URL ?? 'http://127.0.0.1:5173';
const BASELINE_DIR = resolve(process.cwd(), '.visual/baseline');
const CAPTURE = process.env.VISUAL_UPDATE === '1';

/** The three acceptance sizes from `docs/srsV0.1.1.md` §11. */
const SIZES = [
  { name: '1080x720', width: 1080, height: 720 },
  { name: '720x520', width: 720, height: 520 },
  { name: '1440x720', width: 1440, height: 720 },
] as const;

const THEMES = ['dark', 'light'] as const;

type Theme = (typeof THEMES)[number];
type Size = (typeof SIZES)[number];

/** Surfaces captured on both sides; the selectors exist in the prototype and in the app. */
const SURFACES = ['table', 'tree', 'detail'] as const;
type Surface = (typeof SURFACES)[number];

const SURFACE_SELECTOR: Record<Surface, string> = {
  table: '.table-shell',
  tree: '.tree-panel',
  detail: '.detail-pane',
};

/**
 * Column widths are the acceptance point on the collections page, not the table's height:
 * the sheet/docked comparison verifies the *geometry* (which side, docked or sheet, all six
 * columns, side-by-side tracks, no page overflow) and the pixels of the tree and the detail,
 * whose sizes the prototype and the app already share. The table's own height differs only
 * because the V1 query band still sits above the grid until #22/#23 move it, so a table
 * pixels baseline would compare that scaffolding rather than this ticket's work.
 */

const baselinePath = (name: string) => resolve(BASELINE_DIR, `${name}.png`);

/**
 * Pixels are compared where the prototype and the app genuinely agree. The table and the
 * tree are pixel-compared only while browsing: with a sheet open the prototype collapses
 * its grid to a single track (the tree stretches to the full width) before floating the
 * pane, while this page keeps the tree and the list in place and floats the sheet over
 * them, so opening the detail never reflows the list underneath. The pane is compared in
 * every scene, and the list/tree geometry is asserted next to each screenshot.
 */
function shouldComparePixels(surface: Surface, detailOpen: boolean): boolean {
  if (surface === 'table') return false;
  if (surface === 'tree' && detailOpen) return false;
  return true;
}

/**
 * The tree is captured in both the browsing scene and the detail scene, and its width differs
 * between them (the detail adds a third track). The scene kind is part of the file name so the
 * two variants never overwrite each other during capture.
 */
function sceneName(
  size: Size,
  theme: Theme,
  surface: Surface,
  kind: 'browse' | 'detail' = 'browse',
): string {
  return `collections-${size.name}-${theme}-${surface}-${kind}`;
}

async function hidePrototypeBadge(page: Page) {
  // The prototype carries a fixed `.proto-badge` hotspot; comparing it would be noise.
  await page.addStyleTag({ content: '.proto-badge{display:none!important}' });
}

async function hideCaret(page: Page) {
  await page.addStyleTag({ content: '*,*::before,*::after{caret-color:transparent!important}' });
}

async function settle(page: Page) {
  // The Dusk waves run a short WebGL intro before the scene is stable.
  await page.waitForTimeout(2600);
}

async function enterCollections(page: Page) {
  await hidePrototypeBadge(page);
  await hideCaret(page);
  await settle(page);
  // Ball → picker → front card; collections is the front card on launch.
  await page.locator('.orb-hit').click();
  await page.waitForSelector('dialog.picker-box[open]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.collection-layout');
  await page.waitForTimeout(1400);
}

/** Rows are the click target on both sides; neither exposes a table action column. */
async function openFirstRowDetail(page: Page) {
  await page.locator('tbody tr[tabindex="0"]').first().click();
  await page.waitForSelector('[aria-label="收藏详情"]');
  await page.waitForTimeout(420);
}

/** Light theme is a class on <html> in both apps; dark is the default state. */
async function applyTheme(page: Page, theme: Theme) {
  await page.evaluate((next) => {
    document.documentElement.classList.toggle('light', next === 'light');
  }, theme);
  await page.waitForTimeout(320);
}

async function prototypeReachable(): Promise<boolean> {
  try {
    const response = await fetch(PROTOTYPE_URL, { signal: AbortSignal.timeout(3000) });
    return response.ok;
  } catch {
    return false;
  }
}

test.describe('collections page: table, tree and row detail', () => {
  test.skip(
    !CAPTURE && !existsSync(BASELINE_DIR),
    `没有本地原型基准：先启动原型（cd prototype && npm run dev，${PROTOTYPE_URL}），再运行 npm run test:visual:update 生成 .visual/ 基准。`,
  );

  if (CAPTURE) {
    test.beforeAll(async () => {
      await mkdir(BASELINE_DIR, { recursive: true });
    });
  }

  for (const size of SIZES) {
    for (const theme of THEMES) {
      // Browsing: the table and the tree with no detail open.
      test(`browse ${size.name} ${theme}${CAPTURE ? ' (capture from prototype)' : ''}`, async ({
        page,
      }) => {
        const surfaces: Surface[] = ['table', 'tree'];
        await runScene(page, size, theme, surfaces, false);
      });

      // The row detail beside the list at the same size and theme.
      test(`detail ${size.name} ${theme}${CAPTURE ? ' (capture from prototype)' : ''}`, async ({
        page,
      }) => {
        // Only the pane is compared in the detail scene. Behind a sheet the prototype
        // temporarily reflows its tree to a full-width stacked panel (its own scaffolding
        // defect, not the target design): `design.md` says the sheet floats over the list
        // and covers table or tree actions until it is closed, which is what the app does.
        // Comparing the tree here would compare that scaffolding rather than the pane.
        const surfaces: Surface[] = ['detail'];
        await runScene(page, size, theme, surfaces, true);
      });
    }
  }

  async function runScene(
    page: Page,
    size: Size,
    theme: Theme,
    surfaces: Surface[],
    detail: boolean,
  ) {
    if (CAPTURE) {
      test.skip(
        !(await prototypeReachable()),
        `本地原型不可用（${PROTOTYPE_URL}）：请先在 prototype 目录运行 npm run dev。`,
      );
    } else {
      // The table is verified by geometry/columns rather than a pixels baseline (see above),
      // so only the tree and the pane need a captured image.
      // Only the surfaces that get a pixels baseline are required (see below).
      const missing = surfaces
        .filter((surface) => shouldComparePixels(surface, detail))
        .filter(
          (surface) =>
            !existsSync(
              baselinePath(sceneName(size, theme, surface, detail ? 'detail' : 'browse')),
            ),
        );
      test.skip(
        missing.length > 0,
        `缺少基准 ${missing.map((surface) => sceneName(size, theme, surface)).join('、')}：运行 npm run test:visual:update（需本地原型）。`,
      );
    }

    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto(CAPTURE ? PROTOTYPE_URL : '/visual.html');
    await enterCollections(page);
    if (detail) await openFirstRowDetail(page);
    await applyTheme(page, theme);

    if (!CAPTURE && detail) {
      // Placement and edge are observable, so a wrong pane fails next to the screenshot
      // rather than only as a pixel diff.
      const pane = page.locator(SURFACE_SELECTOR.detail);
      await expect(pane).toHaveAttribute(
        'data-placement',
        size.name === '1440x720' ? 'docked' : 'sheet',
      );
      await expect(pane).toHaveAttribute('data-side', 'right');
    }

    if (!CAPTURE) {
      // Nothing may overflow the page horizontally at any of the three sizes, and the list
      // keeps all six columns — it compresses and wraps rather than hiding one.
      const metrics = await page.evaluate(() => {
        const table = document.querySelector('.table-shell');
        return {
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          columns: table === null ? 0 : table.querySelectorAll('thead th').length,
          rows: table === null ? 0 : table.querySelectorAll('tbody tr').length,
        };
      });
      expect(metrics.overflow).toBeLessThanOrEqual(0);
      expect(metrics.columns).toBe(6);
      expect(metrics.rows).toBeGreaterThan(0);
    }

    for (const surface of surfaces) {
      if (!shouldComparePixels(surface, detail)) continue;
      const target = page.locator(SURFACE_SELECTOR[surface]).first();
      await expect(target).toBeVisible();
      if (CAPTURE) {
        await target.screenshot({
          path: baselinePath(sceneName(size, theme, surface, detail ? 'detail' : 'browse')),
        });
      } else {
        await expect(target).toHaveScreenshot(
          `${sceneName(size, theme, surface, detail ? 'detail' : 'browse')}.png`,
        );
      }
    }

    if (!CAPTURE) {
      // The list keeps the full column set and, once docked, the pane sits beside it rather
      // than over it: the two tracks never overlap and the list keeps usable width.
      const geometry = await page.evaluate(() => {
        const list = document.querySelector('.collection-main');
        const pane = document.querySelector('.detail-pane');
        const rect = (element: Element | null) =>
          element instanceof HTMLElement
            ? (element.getBoundingClientRect().toJSON() as {
                left: number;
                right: number;
                width: number;
              })
            : null;
        return { list: rect(list), pane: rect(pane) };
      });
      if (detail && size.name === '1440x720') {
        expect(geometry.pane).not.toBeNull();
        expect(geometry.list).not.toBeNull();
        // Side by side, pane on the right, list still wide enough for six columns.
        expect(geometry.pane!.left).toBeGreaterThanOrEqual(geometry.list!.right - 1);
        expect(geometry.pane!.width).toBeGreaterThan(280);
        expect(geometry.list!.width).toBeGreaterThan(560);
      }
      if (detail && size.name !== '1440x720') {
        // A sheet floats over the list on the right edge instead of shrinking it.
        expect(geometry.pane!.width).toBeGreaterThan(300);
        expect(geometry.list!.width).toBeGreaterThan(560);
      }
    }
  }
});

test.describe('collections list keeps long content inside its own scroll container', () => {
  test.skip(() => CAPTURE, '基准捕获模式只生成原型场景');

  test('a long primary value wraps in its cell without widening the page', async ({ page }) => {
    await page.setViewportSize({ width: 1080, height: 720 });
    await page.goto('/visual.html');
    await enterCollections(page);

    // The fixture carries a long URL and long English titles; the primary cell must wrap
    // inside the fixed-layout table instead of pushing the page sideways.
    const metrics = await page.evaluate(() => {
      const scroll = document.querySelector('.table-scroll');
      const primary = Array.from(
        document.querySelectorAll<HTMLElement>('tbody tr > :first-child'),
      ).sort(
        (left, right) => (right.textContent?.length ?? 0) - (left.textContent?.length ?? 0),
      )[0];
      return {
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        primaryOverflowsCell:
          primary === undefined
            ? true
            : primary.scrollWidth > primary.clientWidth + 1 ||
              primary.scrollHeight > primary.clientHeight + 1,
        listScrollsInside:
          scroll instanceof HTMLElement ? scroll.scrollHeight >= scroll.clientHeight : false,
      };
    });
    expect(metrics.pageOverflow).toBeLessThanOrEqual(0);
    expect(metrics.primaryOverflowsCell).toBe(false);
    expect(metrics.listScrollsInside).toBe(true);
  });

  test('saved times stay on a single line at the minimum window', async ({ page }) => {
    await page.setViewportSize({ width: 720, height: 520 });
    await page.goto('/visual.html');
    await enterCollections(page);

    const wrapped = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.table-shell tbody tr')).some((row) => {
        const last = row.lastElementChild;
        return last instanceof HTMLElement && last.getClientRects().length > 1;
      }),
    );
    expect(wrapped).toBe(false);
  });
});
