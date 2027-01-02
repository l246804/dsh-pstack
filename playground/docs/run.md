# 准备和复跑

先读目标场景的步骤和判据。发送模型消息前，按根目录规则确认主模型、推理等级和子代理路由；纯 UI 检查不发送消息。Playground 运行时是 `dsh-web-profile-playground`，worker 生命周期由 `dsh-wpp` 管理。

## 配置模型与角色

模型路由和角色模型默认沿用宿主 web 环境的配置。需要单独指定时，把 [config.example.ts](../config.example.ts) 复制为被 Git 忽略的 `config.local.ts` 并按示例填写；环境变量优先于本地文件和宿主默认值。

## 目标矩阵

| target | 用途 |
| --- | --- |
| `native` | 只读挂载 `native/pstack` 的原生技能基线。 |
| `native-render` | 原生技能基线，额外安装渲染对照依赖。 |
| `adapted` | 安装工作树打包的 `dsh-pstack`。 |
| `adapted-render` | 安装 `dsh-pstack` 和渲染对照依赖。 |
| `preview`、`ui` | 不绑定场景的手动 worker，沿用 DSH 默认权限预设。 |

## 检查和准备

先构建仓库插件、准备渲染对照依赖并检查环境：

```sh
vp run playground:pack
vp run playground:fetch-genui
pnpm exec dsh-wpp doctor --config playground/playground.config.ts --json
pnpm exec dsh-wpp image build --config playground/playground.config.ts --json
pnpm exec dsh-wpp list --config playground/playground.config.ts --json
```

`doctor`、`image build` 和 `list` 不会替代插件打包或渲染依赖校验。它们分别检查环境、构建 worker 镜像和列出配置中的场景与 worker。

## Agent 启动场景 worker

Agent 直接使用 `dsh-wpp` 原生命令准备一个 target 和一个 scenario：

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

成功结果返回访问地址和用于取证的路径；使用返回的 URL 连接浏览器，使用返回路径读取会话记录和日志。不同场景分别执行一次命令。

## 手动预览和 UI 检查

手动 worker 不绑定场景：

| 用途 | 打开并复用 | 重建 | 停止 |
| --- | --- | --- | --- |
| 手动预览（`preview`） | `vp run playground:open` | `vp run playground:reset` | `vp run playground:close` |
| 临时 UI 检查（`ui`） | `vp run playground:ui:open` | `vp run playground:ui:reset` | `vp run playground:ui:close` |

`open` 只复用正在运行且健康的手动 worker（`--reuse`）；worker 尚未创建、已停止或需要重新安装当前构建时使用 `reset`（`--reset`）；`close` 停止 worker 并保留证据目录。需要指定端口时追加 `vp run <task> -- --port <port>`。两个目标都沿用 DSH 默认权限预设。

## Agent 并发规则

Agent 默认串行运行 worker。需要并发时遵循以下规则：

- worker 身份由配置、target 和 scenario 确定；不同身份才能并行。
- 并发时显式分配互不重复的端口，不要依赖自动端口探测。
- 记录启动结果中的 worker 标识、访问地址和证据路径。
- 每个 Agent 只停止自己启动的精确 target 和 scenario。
- 普通流程不使用 `stop --all` 或 `clean`；`--reset` 只由 worker 所有者使用。
- `preview` 和 `ui` 是单例手动 worker，不让多个 Agent 共享。

## 执行和取证

1. 打开启动命令输出的 URL，确认页面工作区与返回路径一致。
2. 按场景步骤操作真实页面，记录会话身份、操作前后状态、提问卡片回答和截图时点。
3. 按场景判据读取 `prepare` 返回路径中的原始记录与 worker 日志。准备成功只说明 worker 启动成功，不代表行为通过。
4. 按 [judge.md](./judge.md) 更新 `results/<scenario-id>/result.md` 和结果索引。
5. 关闭浏览器 session，再用与启动匹配的 target 和 scenario 停止 worker。停止只结束容器并保留文件。

场景 worker 的停止命令如下：

```sh
pnpm exec dsh-wpp stop \
  --config playground/playground.config.ts \
  --target adapted \
  --scenario <scenario-id> \
  --json
```

`clean --stopped` 删除已停止或失败的 worker，`clean --archived` 删除归档目录。它们作用于共享状态目录，只在所有 worker 都完成后由负责人执行：

```sh
pnpm exec dsh-wpp clean --config playground/playground.config.ts --stopped --json
pnpm exec dsh-wpp clean --config playground/playground.config.ts --archived --json
```

浏览器操作按 [ui.md](./ui.md) 执行。

## 修改验证场后

运行 `vp run playground:typecheck`、`pnpm exec dsh-wpp doctor --config playground/playground.config.ts --json` 和相关 target 的 `list` 或 `prepare` 试运行。真实会话按需运行，结果中的日期和结论以最近一次实际证据为准。
