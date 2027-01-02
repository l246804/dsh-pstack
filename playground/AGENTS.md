# Playground

本目录用真实 DSH Web 会话验证 pstack 的行为。运行时由已发布的 `dsh-web-profile-playground` 提供；本仓库只维护 TypeScript 配置、目标、场景、插件 tarball 和结果。

## 入口

| 任务 | 文档 |
| --- | --- |
| 检查环境、列出目标、准备和停止 worker | [docs/run.md](./docs/run.md) |
| 连接浏览器、操作页面与截图 | [docs/ui.md](./docs/ui.md) |
| 新增或调整场景 | [docs/scenarios.md](./docs/scenarios.md) |
| 判断证据、写结果与审批 | [docs/judge.md](./docs/judge.md) |
| 配置本地模型与角色模型 | [config.example.ts](./config.example.ts)、[docs/run.md](./docs/run.md) |
| 查看最近验证结论 | [results/README.md](./results/README.md) |
| 查看模块边界 | [架构文档](../docs/architecture.md#playground) |

## 边界

- [playground.config.ts](./playground.config.ts) 声明验证入口、运行时设置、目标与场景匹配规则。
- [targets.ts](./targets.ts) 声明各目标的插件包、配置补丁、挂载和 seed 组合；[runtime.ts](./runtime.ts) 声明容器与网络等运行时设置；[host-profile.ts](./host-profile.ts) 从宿主配置读取模型路由与凭据环境变量；[seeds.ts](./seeds.ts) 生成 `pstack` 设置、角色路由和权限预设。模型与角色模型的本地配置从 [config.example.ts](./config.example.ts) 复制到被忽略的 `config.local.ts`，环境变量优先。插件安装包由 `scripts/pack-plugin.ts` 写入 `vendor/`，渲染对照依赖由 `scripts/fetch-genui.ts` 准备。
- [scenarios/](./scenarios/) 中的文件通过框架的场景定义导出场景，只使用框架支持的步骤、判据、目标和 seed。
- `dsh-wpp` 负责容器、镜像、worker 状态、日志、归档、workspace、home、profile 和 URL。状态默认写入 `.dsh-playground/`，不要手动维护 worker 文件。
- 真实会话按需运行，不承担发布门禁。证据保留在 worker 目录，仓库只提交 `results/` 中的结论和必要截图。

修改配置、目标或场景后，先运行 `vp run playground:typecheck`，再运行 `pnpm exec dsh-wpp doctor --config playground/playground.config.ts --json`。`dsh-wpp` 的当前参数以 `pnpm exec dsh-wpp <command> --help` 为准。

## 目标和命令

场景目标为 `native`、`native-render`、`adapted` 和 `adapted-render`；render 目标额外安装渲染对照依赖。`preview` 与 `ui` 是手动目标，保留 DSH 默认权限预设。

仓库任务包括 `playground:typecheck`、`playground:pack`、`playground:fetch-genui` 和 `playground:gap-lock`，以及手动 worker 的 `playground:open`、`playground:reset`、`playground:close` 和 `playground:ui:open`、`playground:ui:reset`、`playground:ui:close`。`open` 只复用运行中的健康 worker，`reset` 重建，`close` 停止。场景 worker 直接使用 `dsh-wpp` 命令，完整用法和 Agent 并发规则见 [docs/run.md](./docs/run.md)。
