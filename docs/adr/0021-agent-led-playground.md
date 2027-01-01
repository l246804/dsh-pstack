# 验证场由 agent 操作和取证

Playground 使用 `dsh-web-profile-playground` 为目标和场景创建隔离的 DSH Web worker。`dsh-wpp prepare` 只负责准备可连接的环境并返回 `url`、`stateFile`、`dshHome`、`home` 和 `workspace`；验证 agent 根据场景 `steps` 操作真实客户端，按 `rubric` 读取证据并写结果。

## 决策

- 场景配置用 `defineScenario` 表达用户任务和可观察判据。
- worker 生命周期、容器装配、镜像构建和状态归档交给 `dsh-wpp`，仓库不再维护平行 runner 或 Docker 入口。
- 页面操作、会话记录和产物由 agent 复核，脚本不模拟点击顺序，也不解析页面选择器来代替真实行为。
- `.dsh-playground/` 保存本地运行证据；`results/` 只提交结论和支持结论的截图。

## 取舍

这种流程保留了多会话、设置切换和异步委派的真实交互，同时把易漂移的容器和 worker 细节交给版本化的外部包。