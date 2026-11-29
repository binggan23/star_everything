import { spawnSync } from 'node:child_process';

/**
 * Captures the prototype-comparison baselines into `.visual/baseline/` from the local
 * finalized prototype (`http://127.0.0.1:5173` by default). Never run against the app:
 * baselines always come from the prototype.
 */
process.env.VISUAL_UPDATE = '1';
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const result = spawnSync(npx, ['playwright', 'test', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: process.env,
});
process.exit(result.status ?? 1);
