# 验证结果

每行链接到对应场景最近的实测结论、处理决定和截图。运行方式见 [run.md](../docs/run.md)，判定规则见 [judge.md](../docs/judge.md)。

当前验证场由 `dsh-web-profile-playground@0.2.0` 管理。场景组合使用 `native/base`、`native/render`、`adapted/base` 和 `adapted/render`，分别映射到 `native`、`native-render`、`adapted` 和 `adapted-render`；render 目标加载 `@changfenhuang/dsh-genui@0.23.1`。

| 场景 | 目标与结论 | 处理决定 |
| --- | --- | --- |
| [子代理模型路由](./subagent-model-routing/result.md) | base：缺口成立 | 已批准补齐 |
| [子代理中断](./subagent-interrupt/result.md) | base：缺口成立 | 已批准补齐 |
| [子代理只读沙箱](./subagent-readonly-sandbox/result.md) | base：缺口成立 | 已批准补齐 |
| [视频内嵌播放](./inline-video-playback/result.md) | base：缺口；render：通过 | 已接受降级 |
| [Poteto 新旧会话隔离](./poteto-session-scope/result.md) | adapted：未运行 | 回归 |
| [Agent Teams 新旧会话隔离](./agent-teams-session-scope/result.md) | adapted：未运行 | 回归 |
| [子代理模型限制与会话快照](./subagent-model-session-scope/result.md) | adapted：未运行 | 回归 |
| [检查点触发、间隔与恢复](./poteto-checkpoint-reminder/result.md) | adapted：未运行 | 回归 |
| [检查点压缩重置](./poteto-checkpoint-compaction/result.md) | adapted：未运行 | 回归 |
| [检查点上下文阈值](./poteto-checkpoint-pressure/result.md) | adapted：未运行 | 回归 |
| [Cursor 旧规则与实际委派](./pstack-legacy-cursor-rule/result.md) | adapted：未运行 | 回归 |
| [设置技能写入与回读](./setup-pstack-write/result.md) | adapted：待判定 | 权限预检通过，待实测 |
| [设置页签面板关联](./settings-tab-panels/result.md) | adapted：待复核 | 判据已更新 |

待审批：无。