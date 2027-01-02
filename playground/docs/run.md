# 准备和复跑

先读目标场景的 `steps` 和 `rubric`。场景配置位于 [playground.config.ts](../playground.config.ts)，目标位于 [targets.ts](../targets.ts)。发送模型消息前，按根目录规则确认主模型、推理等级和子代理路由；纯 UI 检查不发送消息。Playground 运行时是 `dsh-web-profile-playground@0.2.0`，worker 生命周期直接由 `dsh-wpp` 管理。

## 目标矩阵

原版的目标组合对应以下 `dsh-wpp` target：

| 原版组合 | target | 用途 |
| --- | --- | --- |
| `native/base` | `native` | 只读挂载 `native/pstack` 的原生技能基线。 |
| `native/render` | `native-render` | 原生技能基线，额外安装 `@changfenhuang/dsh-genui@0.23.1`。 |
| `adapted/base` | `adapted` | 安装工作树打包的 `dsh-pstack`。 |
| `adapted/render` | `adapted-render` | 安装 `dsh-pstack` 和 `@changfenhuang/dsh-genui@0.23.1`。 |

`preview` 和 `ui` 是不绑定场景的手动 worker，沿用 DSH 默认权限预设。场景调用直接指定 target 和 scenario，不再使用 `variant`、`environment` 或批量场景参数。

## 检查和准备

先构建仓库插件、准备富媒体依赖并检查环境：

```sh
vp run playground:pack
vp run playground:fetch-genui
pnpm exec dsh-wpp doctor --config playground/playground.config.ts --json
pnpm exec dsh-wpp image build --config playground/playground.config.ts --json
pnpm exec dsh-wpp list --config playground/playground.config.ts --json
```

`doctor`、`image build` 和 `list` 不会替代插件打包或富媒体 tarball 校验。它们分别检查环境、构建 worker 镜像和列出配置中的场景与 worker。

## 准备一个场景 worker

一次 `prepare` 只准备一个 target 和一个 scenario：

```sh
pnpm exec dsh-wpp prepare \
  --config playground/playground.config.ts \
  --target adapted \
  --scenario <scenario-id> \
  --json
```

需要重新构建同一 worker 时显式使用 `--reset`。它会停止并归档已有 worker：

```sh
pnpm exec dsh-wpp prepare \
  --config playground/playground.config.ts \
  --target adapted \
  --scenario <scenario-id> \
  --reset \
  --json
```

成功结果包含 `slug`、`url`、`stateFile`、`dshHome`、`home`、`workspace` 和 `scenarioFile`。使用返回的 URL 连接浏览器，使用返回路径读取会话记录和日志。不同场景分别执行一次命令，不支持 `--scenarios` 批量入口。

## 手动预览和 UI 检查

手动 worker 不绑定 scenario。`--reuse` 只复用健康的手动 worker；需要重建时改用 `--reset`：

```sh
pnpm exec dsh-wpp prepare \
  --config playground/playground.config.ts \
  --target preview \
  --reuse \
  --port 18991 \
  --json

pnpm exec dsh-wpp prepare \
  --config playground/playground.config.ts \
  --target ui \
  --reset \
  --port 18992 \
  --json
```

结束检查后停止对应的手动 worker：

```sh
pnpm exec dsh-wpp stop \
  --config playground/playground.config.ts \
  --target preview \
  --json

pnpm exec dsh-wpp stop \
  --config playground/playground.config.ts \
  --target ui \
  --json
```

## Agent 并发规则

Agent 默认串行运行 worker。需要并发时遵循以下规则：

- worker 身份由 `config + target + scenario` 确定；不同身份才能并行。
- 并发时显式分配互不重复的 `--port`，不要依赖自动端口探测。
- 记录启动结果中的 `slug`、`url` 和 `stateFile`。
- 每个 Agent 只停止自己启动的精确 `target/scenario`。
- 普通流程不使用 `stop --all` 或 `clean`；`--reset` 只由 worker 所有者使用。
- `preview` 和 `ui` 是单例手动 worker，不让多个 Agent 共享。

## 执行和取证

1. 打开 `prepare` 输出的 `url`，确认页面工作区是输出的 `workspace`。
2. 按场景 `steps` 操作真实页面，记录会话身份、操作前后状态、提问卡片回答和截图时点。
3. 按 `rubric` 读取 `stateFile` 对应的原始记录，必要时读取 `dshHome`、`home` 和 worker 日志。准备成功只说明 worker 启动成功，不代表行为通过。
4. 按 [judge.md](./judge.md) 更新 `results/<scenario-id>/result.md` 和结果索引。
5. 关闭浏览器 session，再用与启动匹配的 `target` 和 `scenario` 停止 worker。停止只结束容器并保留文件。

场景 worker 的停止命令如下：

```sh
pnpm exec dsh-wpp stop \
  --config playground/playground.config.ts \
  --target adapted \
  --scenario <scenario-id> \
  --json
```

`clean --stopped` 删除已停止或失败的 worker，`clean --archived` 删除归档目录。它们作用于共享 `stateDir`，只在所有 worker 都完成后由负责人执行：

```sh
pnpm exec dsh-wpp clean --config playground/playground.config.ts --stopped --json
pnpm exec dsh-wpp clean --config playground/playground.config.ts --archived --json
```

浏览器操作按 [ui.md](./ui.md) 执行。

## 修改验证场后

运行 `vp run playground:typecheck`、`pnpm exec dsh-wpp doctor --config playground/playground.config.ts --json` 和相关 target 的 `list` 或 `prepare` 试运行。真实会话按需运行，结果中的日期和结论以最近一次实际证据为准。
