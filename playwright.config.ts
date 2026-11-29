import { defineConfig } from '@playwright/test';

/**
 * Prototype-comparison harness. Baselines are captured from the local finalized prototype
 * (never from the implementation) into `.visual/`, which is git-ignored: prototype,
 * baselines, diffs and traces never enter the repository.
 *
 * - `npm run test:visual`         compare the app under test with those baselines
 * - `npm run test:visual:update`  re-capture the baselines from the running prototype
 *
 * The app under test mounts through `visual.html` on a deterministic fixture repository;
 * it is test-only and excluded from `npm run build`.
 */
export default defineConfig({
  testDir: './tests/visual',
  // One worker keeps the single WebGL scene at a time; the scenes are sequential anyway.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: './.visual/results',
  // Baselines live outside the app tree and are git-ignored.
  snapshotPathTemplate: '{testDir}/../../.visual/baseline/{arg}{ext}',
  timeout: 120_000,
  expect: {
    timeout: 20_000,
    toHaveScreenshot: {
      // The Dusk background, ball and nav are shader-driven; the comparison guards the
      // layout, typography and component geometry rather than per-pixel shader output.
      // Both sides run with reduced motion, so shader output is static and seeded; the
      // remaining budget only absorbs anti-aliasing and font rasterisation.
      // `VISUAL_MAX_DIFF` lets a reviewer adjust the budget locally.
      maxDiffPixelRatio: Number(process.env.VISUAL_MAX_DIFF ?? 0.02),
      animations: 'disabled',
    },
  },
  use: {
    baseURL: `http://127.0.0.1:${process.env.VISUAL_PORT ?? '1421'}`,
    viewport: { width: 1080, height: 720 },
    deviceScaleFactor: 1,
    colorScheme: 'dark',
    // Static scenes are compared with reduced motion on in BOTH apps, so the shader
    // phases (dust, crest, springs) cannot produce spurious diffs.
    reducedMotion: 'reduce',
    trace: 'off',
    video: 'off',
    launchOptions: {
      // Headless WebGL, as verified for the prototype capture.
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: `npx vite --port ${process.env.VISUAL_PORT ?? '1421'} --strictPort`,
    url: `http://127.0.0.1:${process.env.VISUAL_PORT ?? '1421'}/visual.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
