## 概要

输入框新增 **PStack 技能**菜单，可以按用途查找和调用手动技能。Poteto 新增检查点提醒，帮助模型在长会话中继续遵循工作流。已使用 DSH `0.2.3-alpha.3` 或更高版本的用户可以直接升级插件。

## 新增能力

- 在输入框左下角打开 **PStack 技能**，按名称或用途搜索。选择技能后，命令会插入草稿开头，保留原有内容，供你编辑后发送。
- 开启 **Poteto 工作流**后，上下文占用或用户轮数达到阈值时，模型会在轮次开始收到检查点提醒，之后按设定间隔重复提醒。会话重新打开时接续进度，上下文成功压缩后重新计数。在插件配置的 **通用**页可调整新会话的阈值和间隔。
- 在 **通用**页开启**限制 pstack 子代理显式选择的模型**后，新会话中的子代理只能显式选择已在 **角色模型**中配置的提供方与模型组合，也可以继承父代理的模型。该选项默认关闭。
- 新增 **`/no-prose`**，用类型、lint 或测试替代可自动检查的代理指令，并验证剩余说明是否有助于完成任务。

## 行为变更

- **`/setup-pstack`** 现在从已保存的角色配置开始，确认后只改本次选中的角色，保留其他角色和预算，并在保存后回读核对。
- **Poteto 的模型发现**统一走 `pstack_models` 和 `pstack_roles`。开启工作流后，原生 `list_subagent_models` 也会隐藏。 [ADR 0019](https://github.com/l246804/dsh-pstack/blob/fb76d75/docs/adr/0019-route-poteto-delegation-through-pstack.md)

## 破坏性变更与迁移

- **`decision-write` 和 `decision-audit`** 由上游 **`domain-modeling`** 取代。若项目指令仍引用旧技能，请改为引导 agent 使用 `domain-modeling` 厘清术语、更新术语表和记录架构决策。 [ADR 0018](https://github.com/l246804/dsh-pstack/blob/fb76d75/docs/adr/0018-use-upstream-domain-modeling-for-adrs.md)
- **`pstack_interrupt`** 的返回契约与 DSH 原生中断工具对齐，成功结果表示中断请求已受理。 [工具定义](https://github.com/l246804/dsh-pstack/blob/fb76d75/src/subagent.ts#L313)

## 修复

- 在 **DSH `0.2.3-alpha.4`** 中，即使会话选用非本地执行环境，四个 pstack 工具也可以由宿主调度，包括通过 PTC 嵌套调用。 [DSH 装配核查](https://github.com/l246804/dsh-pstack/blob/fb76d75/docs/dsh-assembly-review.md)
- **关闭角色设置**时会等待正在进行的保存。批量保存部分失败时，弹窗会保留失败项的草稿，方便修改后重试。
- **角色配置**中的未知角色会告警并跳过，其他有效角色仍可使用。保存单个角色时会保留其他条目，空角色也可以保留在配置中并继续调整预算。
- **修复旧会话日志**时会保留之后已保存的 Poteto 开关，避免旧日志中的值覆盖当前选择。

## 兼容基线

- pstack 从 `0.15.49` 升至 `0.15.51`。

## 其他（内部）

- CI 增加 peer 依赖、手动技能目录和上游替换文件检查。发布流程校验说明非空、标记 GitHub 预发行版，并在创建升版提交时同步兼容表、历史归档和徽标。
