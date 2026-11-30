# Star Everything

本地优先的个人收藏应用：用网址、作者和可扩展标签保存、整理并查找跨平台内容。V1 目标为 Linux `.deb` 与 Windows `.exe`，数据保存在本机 SQLite，无需账号或云服务。

需求以 [`docs/srs.md`](docs/srs.md) 为准，领域术语见 [`GLOSSARY.md`](GLOSSARY.md)。

## 开发

要求：Node.js 22+、Rust 1.77+，以及 Tauri 2 的 Linux 系统依赖（WebKitGTK 4.1、GTK 3）。

```sh
npm install
npm run dev                 # 浏览器中的前端
npm run tauri dev           # 桌面应用
npm test                    # Vitest + React Testing Library
npm run build               # 类型检查 + 前端构建
npm run format:check        # Prettier
npm run test:visual         # Playwright 原型视觉对照（需本地原型，见下）
npm run audit:production   # production dependency audit
npm run mutation:check     # full TypeScript mutation run
npm run mutation:check:incremental
npm run mutation:check:labels # quick focused run
npm run tauri build -- --bundles deb
bash scripts/linux-deb-smoke.sh "src-tauri/target/release/bundle/deb/"*.deb   # 安装版冒烟
cargo test --manifest-path src-tauri/Cargo.toml
```

### 视觉对照

`npm run test:visual` 用 Playwright 把应用与**本地定稿原型**逐场景对比（入口球、页面切换器换牌、球体转为顶部导航的中间与终止状态），并验证 Dusk 背景与导航确实由 WebGL 渲染。

前置条件：先在 `prototype/` 目录运行 `npm run dev`（`http://127.0.0.1:5173`），再运行 `npm run test:visual:update` 从原型生成基准；之后 `npm run test:visual` 即可离线对比。原型、基准、差异与报告都放在被忽略的 `.visual/` 中，不入库。缺少原型或基准时用例会明确跳过并说明原因，不会静默通过。应用侧通过 `visual.html` 以确定性夹具数据挂载，构建产物不包含该入口。

在多个 worktree 里工作时，用 `VISUAL_BASELINE_DIR` 让它们共用一份基准，不要在每棵树里重新采集；详见 [`docs/agents/worktrees.md`](docs/agents/worktrees.md)。

### 安装版冒烟

浏览器测试不能代替安装版测试。`scripts/linux-deb-smoke.sh` 装好 `.deb` 后在私有 Xvfb display 上启动安装的程序，确认窗口已映射、schema 迁移与默认数据就位，然后重启一次确认沿用同一数据目录读回；Windows 侧由 `.github/workflows/ci.yml` 的 `windows-installer-smoke.ps1` 覆盖。两者都不驱动界面，光效与键盘交互仍由视觉对照和组件测试覆盖。

## 结构

- `src/domain/`：领域规则（网址/作者至少一项、`Home` 根收藏夹）。
- `src/data/`：`SqlDriver` 端口与收藏仓储；schema 迁移按版本执行。
  - 桌面端适配器：`sqlDriver.ts` + `tauriSqlDriver.ts`（Tauri SQL 插件）。
  - 测试适配器：`src/test/support/`（Node 内置 `node:sqlite`，使用真实 SQLite）。
- `src/app/`：React 界面；`App` 通过 `CollectionRepository` 注入数据层。
- `src-tauri/`：Tauri 2 桌面壳，仅承载原生启动与 SQL 插件桥接。

## CI

`.github/workflows/ci.yml` 在 Linux 上运行前端、Rust、格式和生产依赖检查并构建 `.deb`；在 Windows runner 上构建并上传 NSIS `.exe`；独立 mutation job 运行完整 TypeScript 变异测试。
