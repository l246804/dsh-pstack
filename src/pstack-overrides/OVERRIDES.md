# 发布包替换文件

`pstack/` 中的文件按上游相对路径放置。构建将这些文件复制到 `dist/pstack/`，其他资源来自原生生成树。

| 上游路径 | 替换原因 | 上游升级时复核 |
| --- | --- | --- |
| `skills/setup-pstack/SKILL.md` | Cursor 技能会将用户选择保存为 `.mdc`。DSH 版发现实际可用的路由，写入角色 JSON，并通过 `pstack_roles` 回读。见 [#87](https://github.com/l246804/dsh-pstack/issues/87)。 | 对照角色配置流程和可选的验证技能引导。用 DSH 的运行时能力提供路由和推理强度选项。 |

`upstream.lock.json` 记录 `native/upstream/` 中对应文件的 SHA-256。更新上游后运行 `vp run overrides:check`。按本表复核提示的文件并同步替换内容后，用 `vpx scripts/pstack-overrides.ts --write` 刷新并提交 lock。CI 会执行同一检查。
