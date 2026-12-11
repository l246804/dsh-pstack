# 验证结果

每行链接到对应场景的最近实测结论、处理决定和截图。运行方式见 [run.md](../docs/run.md)，判定规则见 [judge.md](../docs/judge.md)。

| 场景 | Native | 处理决定 | Adapted |
| --- | --- | --- | --- |
| [子代理模型路由](./subagent-model-routing/result.md) | base：缺口成立 | 已批准补齐 | 通过 |
| [子代理中断](./subagent-interrupt/result.md) | base：缺口成立 | 已批准补齐 | 通过 |
| [子代理只读沙箱](./subagent-readonly-sandbox/result.md) | base：缺口成立 | 已批准补齐 | 通过 |
| [视频内嵌播放](./inline-video-playback/result.md) | base：缺口；render：通过 | 已接受降级 | 不适用 |
| [Poteto 会话作用域](./poteto-session-scope/result.md) | 不适用（adapted 专有） | 新增回归场景 | 未运行 |
| [检查点提醒](./poteto-checkpoint-reminder/result.md) | 不适用（adapted 专有） | 新增回归场景 | 未运行 |
| [旧 Cursor 规则优先级](./pstack-legacy-cursor-rule/result.md) | 不适用（adapted 专有） | 新增回归场景 | 未运行 |

待审批：无。
