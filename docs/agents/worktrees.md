# 多 worktree 与共享产物

`implement-spec` 会为每个 ticket 开一个 worktree。每个 worktree 有自己的 `node_modules`、构建产物，以及一份**默认互相隔离**的 `.visual/`。下面这两件事一旦按直觉处理，就会在每个 worktree 里重复付出代价，或者干脆丢东西。

## 视觉基准：一次采集，全部共享

基准只能从定稿原型采集，绝不能用实现截图自证。默认目录是本 checkout 的 `.visual/baseline`，在多个 worktree 里各采一份既慢又容易漂移。

用 `VISUAL_BASELINE_DIR` 指向主工作树的 `.visual/baseline`，让所有 worktree 共用同一份：

```sh
# 主工作树：起原型，采一次基准
cd prototype && npm run dev            # http://127.0.0.1:5173
cd .. && npm run test:visual:update

# 任一 ticket worktree：指向同一份基准做对比
VISUAL_BASELINE_DIR="$HOME/star_everything/.visual/baseline" npm run test:visual
```

差异产物（actual/expected/diff）跟随基准目录，写到 `$VISUAL_BASELINE_DIR/../results`，所以共享时也统一在一处。

基准、原型、差异都不入库；`.visual/` 与 `prototype/` 都在 `.gitignore` 里。

## Subagent 笔记：不要放 `/tmp`

`implement-spec` 需要探索阶段的 markdown 笔记能被后续所有 subagent 读到，因此要求放在仓库之外。**不要把仓库之外理解成 `/tmp`** ——它会被系统定时清理，本次 V0.1.1 的 `/tmp/implement-spec/`（含 CONTEXT.md、各 ticket brief、桌面冒烟配方）就在会话中途整目录消失，导致后续 subagent 无从参考。

放在一个稳定的、被 git 忽略的位置：

```sh
mkdir -p ~/.cache/star-everything/implement-spec
# CONTEXT.md、ticket brief、notes/*.md 都放这里
```

每次开工前先确认目录还在；跨会话接续时，第一件事就是检查它。
