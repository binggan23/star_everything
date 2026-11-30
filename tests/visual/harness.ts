import { resolve } from 'node:path';

/**
 * Where the prototype baselines live.
 *
 * Baselines are captured from the finalized prototype, never from the implementation, and
 * are never committed. They default to this checkout's `.visual/`, which is right for a
 * single working tree. A ticket worktree would otherwise re-capture its own copy of every
 * scene, so `VISUAL_BASELINE_DIR` points several worktrees at one shared directory
 * instead: capture once in the main tree, compare from anywhere.
 */
export const BASELINE_DIR = process.env.VISUAL_BASELINE_DIR
  ? resolve(process.env.VISUAL_BASELINE_DIR)
  : resolve(process.cwd(), '.visual/baseline');

/** Results (actual, expected, diff, error context) follow the baselines when shared. */
export const RESULTS_DIR = process.env.VISUAL_BASELINE_DIR
  ? resolve(process.env.VISUAL_BASELINE_DIR, '../results')
  : resolve(process.cwd(), '.visual/results');

/** The finalized prototype both sides are compared against. */
export const PROTOTYPE_URL = process.env.VISUAL_PROTOTYPE_URL ?? 'http://127.0.0.1:5173';

/** True on the capture run, which photographs the prototype rather than the app. */
export const CAPTURE = process.env.VISUAL_UPDATE === '1';
