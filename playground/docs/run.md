# 准备和复跑

先读目标场景的 `steps` 和 `rubric`。场景配置位于 [playground.config.ts](../playground.config.ts)，目标位于 [targets.ts](../targets.ts)。发送模型消息前，按根目录规则确认主模型、推理等级和子代理路由；纯 UI 检查不发送消息。Playground 运行时是 `dsh-web-profile-playground@0.2.0`，所有本地包装脚本都是 TypeScript。

## 目标矩阵

原版的 variant/environment 组合映射为以下 dsh-wpp target：

| 原版组合 | target | 用途 |
| --- | --- | --- |
| `native/base` | `native` | 只读挂载 `native/pstack` 的原生技能基线。 |
| `native/render` | `native-render` | 原生技能基线，额外安装 `@changfenhuang/dsh-genui@0.23.1`。 |
| `adapted/base` | `adapted` | 安装工作树打包的 `dsh-pstack`。 |
| `adapted/render` | `adapted-render` | 安装 `dsh-pstack` 和 `@changfenhuang/dsh-genui@0.23.1`。 |

`preview` 和 `ui` 是不绑定场景的 adapted 手动 worker，沿用 DSH 默认权限预设。场景运行默认使用 `base`；需要富媒体对照时显式选择 `--environment render`。

## 检查和准备

```sh
vp run playground:typecheck
pnpm exec dsh-wpp doctor --config playground/playground.config.ts --json
vp run playground:image
pnpm exec dsh-wpp list --config playground/playground.config.ts --json
vp run playground:prepare -- --variant adapted --environment base --scenarios <scenario-id> --json
```

`playground:image` 按当前宿主 DSH 版本构建工作实例镜像。`playground:prepare` 接受 `--variant`、`--environment`、`--scenarios` 和 `--list`，会在 `.dsh-playground/workers/` 下创建独立 worker，并返回 JSON。成功结果的 `data` 包含 `url`、`stateFile`、`dshHome`、`home`、`workspace` 和 worker 标识。使用返回的 URL 连接浏览器，使用返回路径读取会话记录和日志。

目标名来自 `targets.ts`，场景名来自 `scenarios/`。列出某个组合的适用场景：

```sh
vp run playground:prepare -- --variant native --environment base --list
vp run playground:prepare -- --variant native --environment render --list
vp run playground:prepare -- --variant adapted --environment base --list
```

准备一个或多个场景时使用逗号分隔的 `--scenarios`。已有 worker 需要先完成取证，再加 `--reset` 重建：

```sh
vp run playground:prepare -- --variant adapted --environment base --scenarios <scenario-id> --reset --json
```

`profile.packages` 引用 `vendor/` 下的 tarball。准备命令会先运行 `playground:pack`，单独调用时执行：

```sh
vp run playground:pack
vp run playground:fetch-genui
```

`playground:pack` 只更新 `vendor/dsh-pstack.tgz`；`playground:fetch-genui` 下载并校验 `vendor/changfenhuang-dsh-genui-0.23.1.tgz`。前者不会删除后者。

## 手动预览和 UI 检查

手动任务不绑定场景。`open` 先复用健康 worker，找不到、已停止或不健康时自动重建；`reset` 始终归档旧 worker 后重建；`close` 停止 worker 并保留证据目录：

```sh
vp run playground:open -- --port 18991
vp run playground:reset -- --port 18991
vp run playground:close

vp run playground:ui:open -- --port 18992
vp run playground:ui:reset -- --port 18992
vp run playground:ui:close
```

这些任务分别操作 `preview` 和 `ui` target。需要直接调用脚本时，可使用 `vpx playground/scripts/manual.ts --mode open|reset|close --environment preview|ui`。

## 执行与取证

1. 打开 `prepare` 输出的 `url`，确认页面工作区是输出的 `workspace`。
2. 按场景 `steps` 操作真实页面，记录会话身份、操作前后状态、提问卡片回答和截图时点。
3. 按 `rubric` 读取 `stateFile` 对应的原始记录，必要时读取 `dshHome`、`home` 和 worker 日志。准备成功只说明 worker 启动成功，不代表行为通过。
4. 按 [judge.md](./judge.md) 更新 `results/<scenario-id>/result.md` 和结果索引。
5. 关闭浏览器 session，然后停止 worker。停止只结束容器并保留文件。

```sh
vpx playground/scripts/stop.ts --variant adapted --environment base --scenarios <scenario-id> --json
vpx playground/scripts/stop.ts --all --json
```

`clean --stopped` 删除已停止 worker，`clean --archived` 删除归档目录。删除前先完成证据核对：

```sh
pnpm exec dsh-wpp clean --config playground/playground.config.ts --stopped --json
pnpm exec dsh-wpp clean --config playground/playground.config.ts --archived --json
```

## 浏览器和手动检查

浏览器操作按 [ui.md](./ui.md) 执行。临时检查也用 `playground:open` 或 `playground:ui:open` 创建手动目标 worker，结束后用配对的 close 任务；不要创建第二套 worker 管理脚本。

修改插件设置或页签交互时，在包含该行为的场景 worker 中复核；若需要长期回归，把步骤和判据加入对应场景。

## 修改验证场后

运行 `vp run playground:typecheck`、`pnpm exec dsh-wpp doctor --config playground/playground.config.ts --json` 和相关场景的 `list`/`prepare` 试运行。真实会话按需运行，结果中的日期和结论以最近一次实际证据为准。