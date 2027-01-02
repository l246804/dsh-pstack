# Playground

本目录用真实 DSH Web 会话验证 pstack 的行为。运行时由已发布的 `dsh-web-profile-playground@0.2.0` 提供；本仓库只维护 TypeScript 配置、目标、场景、插件 tarball 和结果。

## 入口

| 任务 | 文档 |
| --- | --- |
| 检查环境、列出目标、准备和停止 worker | [docs/run.md](./docs/run.md) |
| 连接浏览器、操作页面与截图 | [docs/ui.md](./docs/ui.md) |
| 新增或调整场景 | [docs/scenarios.md](./docs/scenarios.md) |
| 判断证据、写结果与审批 | [docs/judge.md](./docs/judge.md) |
| 查看最近验证结论 | [results/README.md](./results/README.md) |
| 查看模块边界 | [架构文档](../docs/architecture.md#playground) |

## 边界

- [playground.config.ts](./playground.config.ts) 通过 `defineConfig` 声明 `runtime`、`targets` 和场景文件匹配规则。
- [targets.ts](./targets.ts) 声明各目标的插件包、profile patch、挂载和 seed 组合；[runtime.ts](./runtime.ts) 声明容器命令、网络、状态目录和公开主机；[host-profile.ts](./host-profile.ts) 从宿主 web profile patch 读取模型路由、provider 环境变量和模型 patch 行；[seeds.ts](./seeds.ts) 生成 `pstack` 设置、角色路由和权限预设。插件安装包由 `scripts/pack-plugin.ts` 写入 `vendor/`，富媒体对照使用 `@changfenhuang/dsh-genui@0.23.1`。
- [scenarios/](./scenarios/) 中的文件通过 `defineScenario` 导出场景。场景只使用 `id`、`steps`、`rubric`、`targets` 和 `dsh-web-profile-playground` 支持的 seed 字段。
- `dsh-wpp` 负责容器、镜像、worker 状态、日志、归档、workspace、home、profile 和 URL。状态默认写入 `.dsh-playground/`，不要手动维护 worker 文件。
- 真实会话按需运行，不承担发布门禁。证据保留在 worker 目录，仓库只提交 `results/` 中的结论和必要截图。

修改配置、目标或场景后，先运行 `vp run playground:typecheck`，再运行 `pnpm exec dsh-wpp doctor --config playground/playground.config.ts --json`。`dsh-wpp` 的当前参数以 `pnpm exec dsh-wpp <command> --help` 为准。

## 目标和命令

场景目标为 `native`、`native-render`、`adapted` 和 `adapted-render`；render 目标额外安装 `@changfenhuang/dsh-genui@0.23.1`。`preview` 与 `ui` 是手动目标，保留 DSH 默认权限预设。

仓库脚本只负责 `playground:typecheck`、`playground:pack`、`playground:fetch-genui` 和 `playground:gap-lock`。worker 生命周期直接使用 `dsh-wpp`，命令和 Agent 并发规则见 [docs/run.md](./docs/run.md)。
