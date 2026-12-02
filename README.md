# Star Everything

本地优先的个人收藏应用。把网址、作者和标签收进一个地方，按收藏夹整理，用搜索和筛选找回；数据存在你本机的 SQLite 里，不需要账号，也不上传任何东西。

面向 Linux（`.deb`）与 Windows（`.exe`），最低支持窗口 720×520。

## 界面

![启动入口](docs/images/entry.jpg)

启动时是一颗悬浮的光球。点开它，球体压扁、展开成一叠页面卡片；选中一张，光球连续移动到顶部，展开成横向导航。四个工作页随时可以切换，也可以在任意页面按 `Ctrl+K` 唤出同一套卡片切换器。

| 页面切换器                                      | 筛选页                                 |
| ----------------------------------------------- | -------------------------------------- |
| ![页面切换器](docs/images/page-picker-dark.jpg) | ![筛选页](docs/images/filter-dark.jpg) |

收藏夹页把目录树和条目放在同一页，选中目录即列出它和所有子孙目录里的收藏；点开条目，详情面板在宽窗口下与列表并排停靠，窗口不够宽时改为从同侧滑出的浮层。

![收藏夹页](docs/images/folders-dark.jpg)

搜索覆盖标题、网址、作者、平台标签、内容标签和收藏夹路径。点击列标题打开该列的排序与筛选，同维度多选按「任一满足」，跨维度按「同时满足」，已应用的条件可以逐项移除。

| 新增收藏                                         | 回收站                                |
| ------------------------------------------------ | ------------------------------------- |
| ![新增收藏](docs/images/new-entry-lightflow.jpg) | ![回收站](docs/images/trash-dark.jpg) |

新增收藏时弹窗外缘有一圈流动的光；取消或保存后即消失，不影响任何操作。回收站保留 30 天，显示每项剩余天数，恢复删除组时整个目录层级和条目原归属一起还原。

| 设置                                   | 浅色主题                                   |
| -------------------------------------- | ------------------------------------------ |
| ![设置](docs/images/settings-dark.jpg) | ![浅色主题](docs/images/folders-light.jpg) |

跟随系统 / 浅色 / 深色主题，面板透明度 55%–100%，可减少动效。备份是完整的 JSON 文件，支持导出、合并导入与替换导入。

## 安装

从 [Releases](https://github.com/binggan23/star_everything/releases) 下载对应平台的安装包。

**Linux（Debian / Ubuntu，amd64）**

```sh
sudo apt install ./Star.Everything_0.1.1_amd64.deb
```

**Windows（x64）**

运行 `Star.Everything_0.1.1_x64-setup.exe`，按提示完成安装。

首次启动会在用户数据目录创建本地数据库，不需要联网。

## 使用

- 每次启动从光球进入。收藏夹页默认选中 `Home`。
- `Ctrl+K` 在任意页面打开页面切换器；方向键换卡，`Enter` 进入，`Escape` 关闭。焦点在输入框内时不拦截该快捷键。
- 新增收藏时，网址与作者至少填一项；两者都填也可以。
- 删除收藏先进入回收站，30 天后自动清理，也可以手动永久删除。
- 所有操作支持键盘：列表行、详情操作、对话框、目录树与排序筛选控件都有可见焦点和明确名称。

## 开发

要求：Node.js 24（见 `.nvmrc`）、Rust 1.100，以及 Tauri 2 的 Linux 系统依赖（WebKitGTK 4.1、GTK 3）。

```sh
npm install
npm run dev                 # 浏览器中的前端
npm run tauri dev           # 桌面应用
npm test                    # Vitest + React Testing Library
npm run build               # 类型检查 + 前端构建
npm run format:check        # Prettier
npm run audit:production    # production dependency audit
npm run mutation:check      # full TypeScript mutation run
npm run tauri build -- --bundles deb
cargo test --manifest-path src-tauri/Cargo.toml
```

### 视觉对照

`npm run test:visual` 用 Playwright 把应用与本地定稿原型逐场景对比（入口球、页面切换器换牌、球体转为顶部导航的中间与终止状态），并验证 Dusk 背景与导航确实由 WebGL 渲染。

前置条件：先在 `prototype/` 目录运行 `npm run dev`（`http://127.0.0.1:5173`），再运行 `npm run test:visual:update` 从原型生成基准；之后 `npm run test:visual` 即可离线对比。原型、基准、差异与报告都放在被忽略的 `.visual/` 中，不入库。缺少原型或基准时用例会明确跳过并说明原因，不会静默通过。应用侧通过 `visual.html` 以确定性夹具数据挂载，构建产物不包含该入口。

在多个 worktree 里工作时，用 `VISUAL_BASELINE_DIR` 让它们共用一份基准，不要在每棵树里重新采集；详见 [`docs/agents/worktrees.md`](docs/agents/worktrees.md)。

### 安装版冒烟

浏览器测试不能代替安装版测试。`scripts/linux-deb-smoke.sh` 装好 `.deb` 后在独立虚拟显示上启动安装的程序，确认窗口已映射、schema 迁移与默认数据就位，然后重启一次确认沿用同一数据目录读回；Windows 侧由 CI 的 `windows-installer-smoke.ps1` 覆盖。两者都不驱动界面，光效与键盘交互仍由视觉对照和组件测试覆盖。

### 发布

打 tag 即发布。`release.yml` 会校验 tag 与三处版本号一致，在 Linux 与 Windows 上分别构建安装包、跑安装版冒烟，然后创建 GitHub Release 并附上产物。发布说明取自 `docs/releases/<tag>.md`，与代码一起评审。

## 结构

- `src/domain/`：领域规则（网址/作者至少一项、`Home` 根收藏夹）。
- `src/data/`：`SqlDriver` 端口与收藏仓储；schema 迁移按版本执行。
  - 桌面端适配器：`sqlDriver.ts` + `tauriSqlDriver.ts`（Tauri SQL 插件）。
  - 测试适配器：`src/test/support/`（Node 内置 `node:sqlite`，使用真实 SQLite）。
- `src/app/`：React 界面；`App` 通过 `CollectionRepository` 注入数据层。
- `src/components/rb/`：原型验证过的 React Bits 组件（`GradientWaves`、`CrystalizedBall`、`CardSwap`、`GooeyNav`、`LaserFlow`、`SpecularButton`、`SpringCheck`、`WakeSlider`）。
- `src-tauri/`：Tauri 2 桌面壳，仅承载原生启动与 SQL 插件桥接。

需求以 [`docs/srs.md`](docs/srs.md) 为准，V0.1.1 前端重构见 [`docs/srsV0.1.1.md`](docs/srsV0.1.1.md)，领域术语见 [`GLOSSARY.md`](GLOSSARY.md)。

## CI

`.github/workflows/ci.yml` 在 Linux 上运行前端、Rust、格式和生产依赖检查并构建 `.deb`；在 Windows runner 上构建并上传 NSIS `.exe`；独立 mutation job 运行完整 TypeScript 变异测试。
