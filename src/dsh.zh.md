# DeepSeek Harness 中的 pstack

pstack 技能使用 Cursor 名称。在 DeepSeek Harness 中，用下面的表格映射技能里的每个 Cursor 名称。`<pstack>` 指已安装的 `dsh-pstack` 包中存放 `skills/` 和 `docs/` 的目录。

按 DSH 提供的入口调用表中的工具：

- 工具列表中有该名称：直接调用。
- 通过其他工具提供：按该工具的说明调用对应能力。
- 没有可用入口：按对应行的说明替代或跳过。

## 插件工具

| Tool | Purpose |
| --- | --- |
| `pstack_subagent` | 一次调用启动一个子代理，完成时通过通知返回。它不是后台 job；不要用 `job_output` 等它。 |
| `pstack_interrupt` | 按 `list_agents` 的名称或 Session id 中断一个 pstack 子代理的当前回合。内置 preset 禁用了原生 `interrupt_agent`，所以这是中断入口。 |
| `pstack_models` | 列出本部署为 setup 发现提供的 `provider`、`model` 和 `reasoning_effort` 路由。它不读取角色文件；角色查询用 `pstack_roles`。列出的路由在调用时仍可能失败。 |
| `pstack_roles` | 报告每个角色的已配置路由、可用 `efforts` 和默认档位。任何角色到模型的查询都用它，给 `pstack_subagent` 选模型时使用这些路由值。 |

## 工具

| Cursor | DeepSeek Harness |
| --- | --- |
| `Task` | 在同一消息中为每个子代理调用一次 `pstack_subagent`。参数以工具 schema 为准，路由选择见「模型」。如果 pstack 对调用方会话启用了子代理模型限制，从 `pstack_roles` 选择已配置的 `provider` 和 `model` 组合，或省略两项以继承父代理的路由。 |
| `AskQuestion` | `ask_user_question` 接收一批带选项和自由输入的问题。只有活跃的根代理有人工回答者；被委派的子代理把问题留在结果里。工具不可用时用纯文本提问。 |
| Open a todolist, or copy steps into the todolist tool | `todo_write` 打开列表或把步骤写入列表，替换整个列表，且没有 `skipped` 状态。跳过的步骤保持可见，在 `content` 中写 `skip: <reason> - <step>`，状态设为 `completed`。 |
| Run another pstack skill (`/name` 或 "the **name** skill") | 会话技能目录里的技能用原生 `skill`；用户 `/name` 手势会直接注入技能。被 `disable-model-invocation: true` 隐藏的上游 pstack 技能，读取 `<pstack>/skills/<name>/SKILL.md`。内置帮助技能是 `poteto-help`。 |
| `Grep`, `Glob` | `grep` 和 `glob` 是原生工具；只有两者都不存在时才用 `bash` 的 `rg`。 |

## 子代理字段

| Cursor | DeepSeek Harness |
| --- | --- |
| `subagent_type: generalPurpose` | `agent_preset: "general"`（默认值）加入父 preset 并继承其工具。 |
| `poteto-agent`, `comment-sicko` | `agent_preset: "poteto-agent"` 或 `agent_preset: "comment-sicko"`。它们是 agent preset，不是 `subagent_type` 值。 |
| `poteto-agent` 文件里的 `model:` 行 | 它保存的是 Cursor slug。忽略它；从 `pstack_roles` 选择 `provider`、`model` 和 `reasoning_effort`，或省略它们继承父级路由。 |
| `readonly: true` | `agent_preset: "readonly"` 给子代理只读沙箱。需要写入时用 `general`。 |
| `readonly: false` | `agent_preset: "general"`。 |
| `environment: "cloud"` | 没有云代理。可用时用 `enter_worktree` 在本地工作树中工作；否则按规则跳过。 |
| `environment: "local"` | 省略该参数。子代理在调用方位于 DSH 宿主上的工作目录启动。 |
| `cloud_base_branch: <b>` | 把 `<b>` 作为 `enter_worktree.from` 传入；否则让子代理先 checkout `<b>`。 |
| `run_in_background: true` | 省略；子代理由 Plugin tools 托管。 |
| `resume` | 用原生 `send_message`，按 `list_agents` 报告的名称或 Session id 续聊 pstack 子代理。只有永久停止时才新建 `pstack_subagent`。 |
| `file_attachments` | 在 `prompt` 中列出真实路径，子代理用 `read` 读取。 |

## Agent Teams

会话启用 Agent Teams 时，每个 `pstack_subagent` child 都是 teammate，共享任务板是可选的。

共享或耐久工作时用板：多个 child 汇入同一交付物、步骤有顺序、另一个成员接手，或 Lead 在 child 返回后还要追踪任务。单个 child 且 Lead 只消费一次结果时不建任务。

用板时，先创建任务，再用 `name` 启动 child，把任务 reassign 给这个名称，并把任务 id 写进 child prompt。每次更新前重读任务。只有 owner 完成任务。Lead 代为收尾前先把任务 reassign 给 Lead。`pstack_roles` 报告的是模型路由，不是 Team 成员。

## 模型

| Cursor | DeepSeek Harness |
| --- | --- |
| `claude-<family>-<version>-<effort>[-fast]`, such as `claude-opus-5-5-xhigh` | 去掉 `-fast`。从 `pstack_roles` 读取角色的 `provider`、`model` 和 `reasoning_effort`，调整推理强度时使用已公布的档位。 |
| A `gemini-*` or other non-Claude slug | 用户为任务明确指定模型时，选择最接近的已公布路由，或省略路由以继承父路由。说明选择了哪种。 |
| `auto` or `inherit-parent` | 省略路由，子代理继承父路由。 |
| The `pstack-models.mdc` rule, `~/.cursor/rules/pstack-models.mdc` | 通过 `pstack_roles` 查询角色路由和配置状态。每次调用都读取 `$DSH_HOME/pstack/models.json`。即使技能列出 Cursor 默认值，角色为空或条目为继承时也省略 `provider`、`model` 和 `reasoning_effort`，沿用父路由。 |
| A role value `<model> <effort>`, such as `opus high` | 使用 `pstack_roles` 返回的结构化路由。对有序角色列表保留顺序，并按技能规则选取条目。 |

子代理换路由时，省略 `reasoning_effort` 使用目标模型默认档位；沿用父路由时，省略则保留父级 effort。

## 路径

| Cursor | DeepSeek Harness |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | 项目技能位于 `.dsh/skills/` 或 `.agents/skills/`；用户技能位于 `$DSH_HOME/skills/` 或 `$DSH_AGENTS_HOME/skills/`。随包 pstack 技能位于 `<pstack>/skills/`，通过读取 `SKILL.md` 加载。 |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | 在 `SKILL.md` 旁解析包资源；插件 manifest 是 `package.json` 的 `dsh` 段。 |
| `.cursor/rules/*.mdc`, always-applied rules | `AGENTS.md` 兼容链。DeepSeek Harness 不读取 `.mdc`。 |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | 包内存在该文件时使用 `<pstack>/<path>`。读取本地副本，需要链接时给用户公开 URL。技能中的相对路径，以该技能 `SKILL.md` 所在目录为基准解析。 |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `$DSH_HOME/sessions/<project-key>/<session-id>/`。可选 session search 增加面向模型的搜索工具。 |

## 本地替代

| Cursor | DeepSeek Harness |
| --- | --- |
| `create-skill` | 用 vendored `writing-for-agents` 技能创建或评审技能，再直接写并校验 `SKILL.md`。 |
| `/deslop` | 用 vendored `deslop` 技能处理代码噪声；`unslop` 只处理 prose。 |
| `/loop` | 自动继续用 `create_goal`，定时心跳用 `schedule_create`，可观察事件用后台 `bash` watcher。 |
| `control-ui`, `control-cli`, `cursor-team-kit` | 使用 vendored 指令技能；浏览器或 PTY 依赖写在其 `SKILL.md`。 |

## Cursor 专属功能

跳过步骤时，写明 `Skipped in DeepSeek Harness: <step>. <reason>.`，然后继续，不追问或重试。后续步骤需要缺失的产物时，保留占位符，并在这条说明中点名。跳过不算通过。

| Cursor | DeepSeek Harness |
| --- | --- |
| Cursor Automations、`/automate`、routines、webhooks、`SendToUser` secrets | 按行跳过。步骤适合时改用本地调度或后台工作。 |
| Bugbot | 把 PR 评论当普通 review thread，使用步骤给出的 `gh` 命令；没有检查或评论时跳过启动或等待 Bugbot。 |
| Cursor cloud agents | 把 `environment: "cloud"` 映射到本地工作树；需要云机器的步骤跳过。 |
| A built-in PR tool | 用 `bash` 里的步骤 `gh` 命令；这不是跳过，不写跳过行。 |
| Cursor Projects | 按行跳过；没有持久云 Project 协调器。 |
