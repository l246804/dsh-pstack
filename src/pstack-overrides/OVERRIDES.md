# 发布包替换文件

`pstack/` 中的文件按上游相对路径放置。构建将这些文件复制到 `dist/pstack/`，其他资源来自原生生成树。

| 上游路径 | 替换原因 | 上游升级时复核 |
| --- | --- | --- |
| `skills/setup-pstack/SKILL.md` | Cursor 技能会将用户选择保存为 `.mdc`。DSH 版发现实际可用的路由，写入角色 JSON，并通过 `pstack_roles` 回读。见 [#87](https://github.com/l246804/dsh-pstack/issues/87)。 | 对照角色配置流程和可选的验证技能引导。用 DSH 的运行时能力提供路由和推理强度选项。 |
