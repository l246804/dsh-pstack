# Playground

本目录用真实 DSH Web 会话验证缺口与回归。场景保存在 `scenarios/*.ts`；缺口来源、对应关系与 gap-lock 维护遵循 [场景契约](./docs/scenarios.md)。

## 入口

| 任务 | 文档 |
| --- | --- |
| 配置、运行、检查进度或收集截图 | [docs/run.md](./docs/run.md) |
| Agent 检查客户端交互与截图 | [docs/ui.md](./docs/ui.md) |
| 新增或调整场景 | [docs/scenarios.md](./docs/scenarios.md) |
| 分析结果、提出建议、记录审批 | [docs/judge.md](./docs/judge.md) |
| 查看最近验证结论 | [results/README.md](./results/README.md) |
| 修改 runner 或存储适配 | [模块职责](../docs/architecture.md#playground-runner) |

## 边界

- `native` 验证 DSH 标准运行时和最小适配答案，`adapted` 验证加载本插件后的行为。环境定义见 `runner/scenario/environments.ts`；`render` 是可选插件对照。
- 每个 worker 是独立 Docker 容器；挂载与隔离以 `runner/container/spec.ts` 为准。场景定义、仓库根和宿主 home 不进入容器。
- `config.ts` 是本地配置入口，字段见 [config.example.ts](./config.example.ts)。真实会话的模型选择遵循根目录规则。
- 运行记录和完整 session 留在 worker 本地；对外只提交 `results/` 中的简短结果和选用截图，每项结果对应一个场景 id。
- 真实会话按需运行，不承担发布门禁。上游或插件版本变化不要求刷新结果；行为或判据变化时复核受影响场景，由用户决定重跑。

## DSH 升级必查点

runner 只在这些位置依赖 DSH 实现。升级后先核对本表，再决定是否改代码；会话语义分析不在此列，由分析者读 Host 导出的 transcript 完成。

| 依赖 | 位置 | 升级后核对 |
| --- | --- | --- |
| 会话日志文件名、压缩、事件类型（入口、回合结束、路由、子代理活动） | `runner/storage/sessions.ts`、`runner/evidence/session-facts.ts` | 新日志仍能被发现和读取，`turn/end` 判定仍成立 |
| Host 会话 Markdown 导出路由 | `runner/storage/sessions.ts` 的 `SESSION_MARKDOWN_PATH` | `GET /api/session.markdown?sessionId=` 仍返回 transcript |
| 客户端 DOM 选择器与中文文案 | `runner/browser/page.ts`、`runner/browser/capture.ts`、`runner/browser/bootstrap.ts` | 开始会话、发送、问答卡片、截图与 bootstrap 就绪探测（模型座席、effort 标签、登录墙）仍可用；先跑一个场景确认 |
| 工作区存储 unit 名、版本与类型导入 | `runner/storage/workspaces.ts`（含 `@deepseek-ai/dsh-workspace` 类型） | 版本不匹配会在 prepare 阶段报错，按新版本更新常量；类型契约变更先在 `playground:typecheck` 报错 |
| worker patch 行 id 与 config 字段 | `runner/worker/home.ts`、`runner/worker/profile.ts` | 模型、审批、权限、locale 各行与 profile patch 镜像（`profiles/web/cordis.patch.yml`）仍被宿主接受；会话默认预设来自基础 bundle，靠 seat 断言兜底 |
| 启动日志里的 URL 行 | `runner/container/docker.ts` | 正则仍能取到 `dsh web:` 之后带认证参数的 URL |
