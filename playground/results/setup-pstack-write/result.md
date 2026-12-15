# [设置技能写入与回读](../../scenarios/setup-pstack-write.ts)

| 环境 | 最近实测 | 结论 | 依据 |
| --- | --- | --- | --- |
| adapted/base | 2026-12-15 | 待判定 | 空会话记录为 `danger-full-access`、审批 `never`。按会话策略调用容器内 DSH 文件权限检查，`/dsh/home/pstack/models.json` 获准写入；同批 `workspace-write` 对照场景对该路径返回 `FS_SANDBOX_DENIED`。 |

页面能找到适配后的 `/setup-pstack`。未发送模型消息，尚不能判断技能选用的写入路径和新旧会话回读结果。
