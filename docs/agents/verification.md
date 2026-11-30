# 开发验证

## 快速检查

```sh
npm ci
npm test
npm run build
npm run format:check
shellcheck scripts/*.sh
npm run audit:full
npm run audit:production
source "$HOME/.cargo/env" 2>/dev/null || true
cargo test --manifest-path src-tauri/Cargo.toml
cargo fmt --manifest-path src-tauri/Cargo.toml --check
```

## Mutation

`npm run mutation:check` runs the complete TypeScript scope from `stryker.config.json` with `--force`, so CI does not accept a cached incremental score. Use `npm run mutation:check:incremental` during iteration and `npm run mutation:check:labels` for a fast focused check. CI runs the complete scope with a 30-minute job timeout.

The initial full baseline after adding direct domain tests is **93.40%** (481 killed, 32 survived, 2 no-coverage, 274 compile errors; compile errors are excluded from the score). Per-file scores: backup 92.19%, metadata 92.69%, labels 85.00%, platforms 100%, discovery 100%, trash 100%. The 90% break threshold is 3.4 percentage points below the aggregate baseline, allowing a small amount of normal test evolution while preventing material regressions; it also remains above the lowest per-file score.

All 274 checker errors are TypeScript compile failures caused by generated mutants, not failures in the unmutated project. They arise when mutations remove type guards, alter literal/object types, or change nullability and consequently make production code or its typed tests invalid. The unmutated `npm run build` and test dry run pass. The two no-coverage mutants replace defensive fallback values that are unreachable for these APIs: the HTML attribute regex always supplies a capture for each match, and `String.prototype.split` always returns at least one item.

## Desktop packages

Linux builds and uploads a `.deb`. Windows builds and uploads an NSIS `.exe` from the `windows-latest` runner. A successful build proves packaging, not installed-app behavior, so both platforms also smoke the **installed** app:

- `scripts/linux-deb-smoke.sh <path-to.deb>` installs the package, starts it on a private Xvfb display, and asserts the window maps, the database reaches the expected schema with `Home` and default settings, and a relaunch reuses that database. `--no-install` extracts the package instead of installing it (no `sudo`); `SMOKE_DISPLAY=:0` drives an existing display instead of starting Xvfb.
- `scripts/windows-installer-smoke.ps1` runs on the `windows-latest` runner and validates the installed app's database through `scripts/verify-windows-smoke-db.mjs`, which both platforms share.

Neither smoke drives the UI: the WebGL glow, keyboard reachability and every visual state stay with `npm run test:visual` and the component tests. Do not force `WEBKIT_DISABLE_COMPOSITING_MODE` on a real display, only on a GPU-less Xvfb needs it; forcing it makes the app crawl and misreads as a packaging performance problem.

## CI

The Windows runner gets `--testTimeout=60000` because its slower, noisier machine has timed out two long user-event tests that pass on the same commit elsewhere; the Linux step keeps the shared 15s default.

`.github/workflows/ci.yml` runs frontend tests/build/format, full and production dependency audits, Rust tests/formatting, Linux packaging plus the installed `.deb` smoke, Windows packaging plus the installed `.exe` smoke, and the full mutation job. Push the integration branch or open a pull request to execute it; local results do not replace the Windows runner.

## Shell scripts

`shellcheck scripts/*.sh` runs in CI and in the pre-commit hook. Shellcheck catches quoting and word-splitting mistakes but not semantic traps such as splicing a variable into a `VAR=value command` prefix, where bash resolves assignments before parameter expansion and treats the result as a command name. Pass optional environment through `env` instead.
