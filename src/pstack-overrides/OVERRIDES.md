# 发布包替换文件

`pstack/` 中的文件按上游相对路径放置，构建时替换原生生成树的同名资源。本表须列全 `pstack/` 下每个替换文件，由 `tests/documentation.test.ts` 检查。

| 上游路径 | 替换原因 | 上游升级时复核 |
| --- | --- | --- |
| `docs/guide/01-setup.md` | 随包指南说明 DSH 的角色 JSON、预算设置和同会话生效方式。 | 对照随包 setup 的步骤、验证技能引导和 README 的配置入口。 |
| `skills/poteto-help/SKILL.md` | 路由问题按 `pstack_roles` 的当前结果作答，配置和技能使用指向 DSH 的入口与适配答案。 | 对照 setup、费用和模型选择相关的指引，以及帮助中推荐的技能及其运行时要求。 |
| `skills/setup-pstack/SKILL.md` | Cursor 技能会将用户选择保存为 `.mdc`。DSH 版发现实际可用的路由，写入角色 JSON，并通过 `pstack_roles` 回读。见 [#87](https://github.com/l246804/dsh-pstack/issues/87)。 | 对照角色配置流程和可选的验证技能引导。用 DSH 的运行时能力提供路由和推理强度选项。 |

`upstream.lock.json` 记录 `native/upstream/` 中对应文件的 SHA-256。更新上游后运行 `vp run overrides:check`。按本表复核提示的文件并同步替换内容后，用 `vpx scripts/pstack-overrides.ts --write` 刷新并提交 lock。CI 会执行同一检查。
