# 验证结果

每行链接到对应场景的最近实测结论、处理决定和截图。运行方式见 [run.md](../docs/run.md)，判定规则见 [judge.md](../docs/judge.md)。

| 场景 | Native | 处理决定 | Adapted |
| --- | --- | --- | --- |
| [子代理模型路由](./subagent-model-routing/result.md) | base：缺口成立 | 已批准补齐 | 通过 |
| [子代理中断](./subagent-interrupt/result.md) | base：缺口成立 | 已批准补齐 | 通过 |
| [子代理只读沙箱](./subagent-readonly-sandbox/result.md) | base：缺口成立 | 已批准补齐 | 通过 |
| [视频内嵌播放](./inline-video-playback/result.md) | base：缺口；render：通过 | 已接受降级 | 不适用 |
| [Poteto 新旧会话隔离](./poteto-session-scope/result.md) | 不适用 | 回归 | 未运行 |
| [Agent Teams 新旧会话隔离](./agent-teams-session-scope/result.md) | 不适用 | 回归 | 未运行 |
| [子代理模型限制与会话快照](./subagent-model-session-scope/result.md) | 不适用 | 回归 | 未运行 |
| [检查点触发、间隔与恢复](./poteto-checkpoint-reminder/result.md) | 不适用 | 回归 | 未运行 |
| [检查点压缩重置](./poteto-checkpoint-compaction/result.md) | 不适用 | 回归 | 未运行 |
| [检查点上下文阈值](./poteto-checkpoint-pressure/result.md) | 不适用 | 回归 | 未运行 |
| [Cursor 旧规则与实际委派](./pstack-legacy-cursor-rule/result.md) | 不适用 | 回归 | 未运行 |
| [设置技能写入与回读](./setup-pstack-write/result.md) | 不适用 | 回归 | 待判定（权限预检通过，待实测写入与回读） |
| [通用设置保存与关闭](./settings-close-save/result.md) | 不适用 | 回归 | 通过 |
| [角色草稿与部分保存](./role-draft-close/result.md) | 不适用 | 回归 | 通过 |
| [设置页签面板关联](./settings-tab-panels/result.md) | 不适用 | 回归 | 通过 |

待审批：无。
