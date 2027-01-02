# 客户端交互验证

本文说明如何使用 `agent-browser` 连接手动 worker 的 URL、操作页面和截图。worker 的准备、状态路径和停止按 [run.md](./run.md) 执行。

## 开始检查

手动预览使用 `preview` target，临时 UI 检查使用 `ui` target。两者都沿用 DSH 默认权限预设：

| 用途 | 打开并复用 | 重建 | 停止 |
| --- | --- | --- | --- |
| 手动预览 | `vp run playground:open` | `vp run playground:reset` | `vp run playground:close` |
| 临时 UI 检查 | `vp run playground:ui:open` | `vp run playground:ui:reset` | `vp run playground:ui:close` |

`open` 只复用正在运行且健康的手动 worker（`--reuse`）；worker 尚未创建、已停止或需要重新安装当前工作树插件时使用 `reset`（`--reset`）。需要指定端口时追加 `-- --port <port>`。打开启动命令输出的 URL，先看交互快照，再按 ref 操作。

先读取 agent-browser 核心技能并生成当前 worktree 的 session 名：

```sh
node_modules/.bin/agent-browser skills get core
node_modules/.bin/agent-browser session id --scope worktree --prefix pstack-ui
```

```sh
node_modules/.bin/agent-browser --session <session> open '<worker-url>'
node_modules/.bin/agent-browser --session <session> snapshot -i
```

每个 worker 使用独立浏览器 session。按场景步骤操作页面，截图写入仓库 `.tmp/`；需要提交的截图复制到 `results/<scenario-id>/`。

## 连接方式

默认使用无头 Chrome。需要可见窗口时加 `--headed`，需要已有 CDP 时加 `--cdp` 和可选的 `--pin-tab`：

```sh
node_modules/.bin/agent-browser --session <session> --headed open '<worker-url>'
node_modules/.bin/agent-browser --session <session> --cdp 9222 --pin-tab open '<worker-url>'
```

启动失败时先运行 `node_modules/.bin/agent-browser doctor`。需要系统依赖时按命令帮助安装。

## 操作和截图

在输入框发送场景任务，记录每次操作前后的会话身份和可见状态。出现提问卡片时按场景步骤回答，并把问题和回答写进证据。长页面先用 `snapshot -i` 找到主滚动区，再调整 viewport 后截图；选择器随页面版本变化时，以当前 snapshot 和 eval 结果为准。

```sh
node_modules/.bin/agent-browser --session <session> screenshot --full /abs/path/shot.png
```

临时截图和调试文件写入 `.tmp/`。截图完成后关闭 session，再运行对应的停止任务：

```sh
node_modules/.bin/agent-browser --session <session> close
vp run playground:close
```

临时 UI 检查把最后一步换成 `vp run playground:ui:close`；场景 worker 按 [run.md](./run.md) 停止。

`preview` 和 `ui` 是单例手动 worker。多个 Agent 并发运行时，不要共享这两个 target；场景 worker 按 [run.md](./run.md) 的 target 和 scenario 身份与端口规则执行。

完整证据规则见 [judge.md](./judge.md)。
