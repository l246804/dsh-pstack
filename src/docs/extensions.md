# 本地扩展

本文件记录非 gap 移植、由本插件主动提供的扩展。普通适配和 bug 修复不在这里重复。

## 记录规则

- 只记录会改变用户可见功能、命令、配置或 UI 的扩展。
- 每条记录用户目标、边界和对应测试或实现文件。
- 不复制代码、schema、参数表或完整 UI 文案，这些以源码和测试为准。
- 普通缺陷由修复提交和测试留存；重复移植问题按 [regressions.md](./regressions.md) 登记。
- playground 缺口分析产生的适配功能，来源留在 `playground/results/<场景 id>/result.md`，此处不重写。

## 当前扩展

| 能力类别 | 用户目标 | 实现入口 |
| --- | --- | --- |
| 插件配置页 | 在插件详情页的「设置」页签内直接展示下述配置能力。 | [Client 入口](../client/index.ts) |
| 手动技能选择器 | 在输入框左下角按场景浏览和搜索手动技能，按需查看本地化的完整上游描述，将命令插入草稿后自行发送；保留正文、引用和附件，不改变上游技能路由。 | [技能选择器](../client/components/ManualSkillPicker.tsx)、[覆盖与漂移校验](../tests/manual-skills-upstream-drift.test.ts)、[目录维护](../../docs/manual-skills.md) |
| 推荐插件管理 | 查看推荐插件及状态，并管理与本插件配合的官方插件。 | [推荐插件页](../client/pages/RecommendedPluginsPage.tsx) |
| 角色模型配置 | 查看和编辑角色路由，无需手写配置文件。 | [角色配置服务](../role-service.ts) |
| 工作流开关 | 在输入区的模型与推理菜单开关当前会话的 Poteto 工作流，并在「设置」页签的「通用」标签页设置新会话默认值。开启后模型选择器的推理等级变为蓝色并在其前显示 Poteto 星标图标，窄屏收起时不显示。 | [Client 入口](../client/index.ts)、[工作流模块](../poteto-toggle.ts) |
| 工作流检查点 | 在用户轮次开始时提醒模型继续遵守 Poteto 工作流。「设置」页签的「通用」标签页为新会话提供首次提醒条件、重复间隔和可编辑的检查点提醒文案。 | [工作流模块](../poteto-toggle.ts)、[触发逻辑](../poteto/checkpoint.ts)、[提醒文案](../poteto/checkpoint-prompt.ts) |
| 子代理模型限制 | 为新会话选择是否将 `pstack_subagent` 的显式模型限定在角色配置中。使用继承时可以直接委派。 | [会话设置](../poteto-toggle.ts)、[委派测试](../tests/subagent.test.ts) |
| 维护修复 | 在「设置」页签的「修复」标签页迁移升级后需要处理的旧会话。 | [维护模块](../poteto/maintenance.ts) |
| 升级发布说明 | 升级插件后自动弹出中英双语更新说明，可临时切换正文语言，并通过版本号旁的切换菜单逐版阅读；可在「设置」页签的「发布说明」标签页随时回看。 | [发布说明服务](../release-notes-service.ts) |

## 验证

- 模块边界见[架构](../../docs/architecture.md#模块与入口)，产品测试在 `src/tests/`，真实会话验证在 `playground/`。
- 新增扩展前先确认它不能由 playground 缺口移植直接满足。
- 扩展改变 DSH 最低支持要求时，按[基线升级流程](../../docs/dsh-baseline-bump.md)更新兼容声明与 README 要求行，由统一入口同步徽标；已发布记录遵循[发布元数据边界](../../docs/architecture.md#发布元数据)。
