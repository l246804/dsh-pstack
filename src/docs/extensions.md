# 本地扩展

本文件记录非 gap 移植、由本插件主动提供的扩展功能。普通适配和 bug 修复不在这里重复。

## 记录规则

- 只记录会改变用户可见功能、命令、配置或 UI 的扩展。
- 每条记录用户目标、边界和对应测试或实现文件。
- 不复制代码、schema、参数表或完整 UI 文案；这些以源码和测试为准。
- 普通缺陷由修复提交和测试留存；重复移植问题按 [regressions.md](./regressions.md) 登记。
- 由 playground 缺口分析产生的适配功能，来源留在 `playground/results/<场景 id>/result.md`，不在这里重写。

## 当前扩展

| 能力类别 | 用户目标 | 实现入口 |
| --- | --- | --- |
| 插件配置入口 | 用户可在插件详情页集中进入下述配置能力。 | [Client 入口](../client/index.ts) |
| 推荐插件管理 | 用户可查看推荐插件及状态，并管理与本插件配合的官方插件。 | [推荐插件页](../client/pages/RecommendedPluginsPage.tsx) |
| 角色模型配置 | 用户可在插件界面查看和编辑角色路由，无需手动改写配置文件。 | [角色配置服务](../role-service.ts) |
| 工作流开关 | 用户可在会话输入区开关 Poteto 工作流，并在配置弹窗设置新会话默认值。 | [工作流模块](../poteto-toggle.ts) |
| 维护修复 | 用户可在配置弹窗的修复页对升级后需要迁移的旧会话执行维护操作。 | [维护模块](../poteto/maintenance.ts) |

## 验证

- 模块边界见[架构](../../docs/architecture.md#模块与入口)，产品测试位于 `src/tests/`，真实会话验证位于 `playground/`。
- 新增扩展前先确认它不能由 playground 缺口移植直接满足。
- 扩展改变 DSH 最低支持要求时，按[基线升级流程](../../docs/dsh-baseline-bump.md)更新兼容声明与 README 要求行，并由统一入口同步徽标；已发布兼容记录遵循[发布元数据边界](../../docs/architecture.md#发布元数据)。
