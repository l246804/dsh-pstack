# Playground

本目录用真实 DSH Web 会话验证缺口与回归。场景保存在 `scenarios/*.ts`；缺口来源、对应关系与 gap-lock 维护遵循 [场景契约](./docs/scenarios.md)。

## 入口

| 任务 | 文档 |
| --- | --- |
| 选择场景、准备/执行/停止 worker、手动预览 | [docs/run.md](./docs/run.md) |
| 连接浏览器、操作页面与截图 | [docs/ui.md](./docs/ui.md) |
| 新增或调整场景、维护 gap-lock | [docs/scenarios.md](./docs/scenarios.md) |
| 判断证据、写结果与审批 | [docs/judge.md](./docs/judge.md) |
| 查看最近验证结论 | [results/README.md](./results/README.md) |
| 修改 runner 或容器装配 | [模块职责](../docs/architecture.md#playground-runner) |

## 边界

- `native` 验证 DSH 标准运行时和最小适配答案，`adapted` 验证加载本插件后的行为。环境定义见 `runner/scenario/environments.ts`；`render` 是可选插件对照。
- 每个场景独占一个 Docker worker；挂载与隔离以 `runner/container/spec.ts` 为准。场景定义、仓库根和宿主 home 不进入容器。
- `config.ts` 是本地配置入口，字段见 [config.example.ts](./config.example.ts)。真实会话的模型选择遵循根目录规则。
- 脚本只准备和停止环境。验证 agent 自行操作浏览器、读取会话并判定，原始证据留在本地；对外只提交 `results/` 中的简短结果和选用截图，每项结果对应一个场景 id。
- 真实会话按需运行，不承担发布门禁。上游或插件版本变化不要求刷新结果；行为或判据变化时复核受影响场景，由用户决定重跑。
