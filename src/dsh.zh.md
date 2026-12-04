# pstack in DeepSeek Harness

pstack 技能使用 Cursor 名称。在 DeepSeek Harness 中，用下面的表格映射技能里的每个 Cursor 名称。`<pstack>` 指已安装的 `dsh-pstack` 包中存放 `skills/` 和 `docs/` 的目录。

按 DSH 提供的入口调用表中的工具：

- 工具列表中有该名称：直接调用。
- 通过其他工具提供：按该工具的说明调用对应能力。
- 没有可用入口：按对应行的说明替代或跳过。

## Plugin tools

| Tool | Purpose |
| --- | --- |
| `pstack_subagent` | 一次调用启动一个子代理，完成时通过通知返回。它不是后台 job；不要用 `job_output` 等它。 |
| `pstack_interrupt` | 按 `list_agents` 的名称或 Session id 中断一个 pstack 子代理的当前回合。内置 preset 禁用了原生 `interrupt_agent`，所以这是中断入口。 |
| `pstack_models` | 列出本部署为 setup 发现提供的 `provider`、`model` 和 `reasoning_effort` 路由。它不读取角色文件；角色查询用 `pstack_roles`。列出的路由在调用时仍可能失败。 |
| `pstack_roles` | 报告每个角色的已配置路由、可用 `efforts` 和默认档位。任何角色到模型的查询都用它，给 `pstack_subagent` 选模型时使用这些路由值。 |

## Tools

| Cursor | DeepSeek Harness |
| --- | --- |
| `Task` | `pstack_subagent` 替代 `Task`；在同一消息里按子代理数多次调用。参数以工具 schema 为准，路由选择见 §Models。 |
| `AskQuestion` | `ask_user_question` 接收一批带选项和自由输入的问题。只有活跃的根代理有人工回答者；被委派的子代理把问题留在结果里。工具不可用时用纯文本提问。 |
| Open a todolist | `todo_write` 替换整个列表，没有 `skipped` 状态。跳过的步骤保持可见，在 `content` 中写 `skip: <reason> - <step>`，状态设为 `completed`。 |
| Run another pstack skill (`/name` 或 "the **name** skill") | 会话技能目录里的技能用原生 `skill`；用户 `/name` 手势会直接注入技能。被 `disable-model-invocation: true` 隐藏的上游 pstack 技能，读取 `<pstack>/skills/<name>/SKILL.md`。内置帮助技能是 `poteto-help`。 |
| `Grep`, `Glob` | `grep` 和 `glob` 是原生工具；只有两者都不存在时才用 `bash` 的 `rg`。 |

## Subagent fields

| Cursor | DeepSeek Harness |
| --- | --- |
| `subagent_type: generalPurpose` | `agent_preset: "general"`（默认值）加入父 preset 并继承其工具。 |
| `poteto-agent`, `comment-sicko` | `agent_preset: "poteto-agent"` 或 `agent_preset: "comment-sicko"`。它们是 agent preset，不是 `subagent_type` 值。 |
| `readonly: true` | `agent_preset: "readonly"` 给子代理只读沙箱。需要写入时用 `general`。 |
| `readonly: false` | `agent_preset: "general"`。 |
| `environment: "cloud"` | 没有云代理。可用时用 `enter_worktree` 在本地工作树中工作；否则按规则跳过。 |
| `environment: "local"` | 没有这个参数；子代理在会话目录启动。 |
| `cloud_base_branch: <b>` | 把 `<b>` 作为 `enter_worktree.from` 传入；否则让子代理先 checkout `<b>`。 |
| `run_in_background: true` | 省略；子代理由 Plugin tools 托管。 |
| `resume` | 用原生 `send_message`，按 `list_agents` 报告的名称或 Session id 续聊 pstack 子代理。只有永久停止时才新建 `pstack_subagent`。 |
| `file_attachments` | 在 `prompt` 中列出真实路径，子代理用 `read` 读取。 |

## Agent Teams

会话启用 Agent Teams 时，每个 `pstack_subagent` child 都是 teammate，共享任务板是可选的。

共享或耐久工作时用板：多个 child 汇入同一交付物、步骤有顺序、另一个成员接手，或 Lead 在 child 返回后还要追踪任务。单个 child 且 Lead 只消费一次结果时不建任务。

用板时，先创建任务，再用 `name` 启动 child，把任务 reassign 给这个名称，并把任务 id 写进 child prompt。每次更新前重读任务。只有 owner 完成任务。Lead 代为收尾前先把任务 reassign 给 Lead。`pstack_roles` 报告的是模型路由，不是 Team 成员。

## Models

| Cursor | DeepSeek Harness |
| --- | --- |
| `claude-<family>-<version>-<effort>[-fast]` | 去掉 `-fast`；DeepSeek Harness 没有速度参数。从 `pstack_roles` 读取角色的 `provider`、`model` 和 `reasoning_effort`，改 `effort` 时使用该路由可用的档位。 |
| `grok-*`、`gpt-*` 或其他非 Claude slug | 选最接近的已公布路由，或省略路由让子代理继承父路由；说明选择了哪种。 |
| `auto` 或 `inherit-parent` | 省略路由；子代理继承父路由。 |
| pstack 角色文件 | `$DSH_HOME/pstack/models.json`。通过 `pstack_roles` 读取；`pstack_subagent` 不解析它。文件缺失时沿用父路由。 |
| 形如 `<model> <effort>` 的角色值 | 使用 setup-pstack 段描述的结构化 route 对象；不要把 `provider/model` 拼成字符串或再拆开。 |

子代理换路由时，省略 `reasoning_effort` 使用目标模型默认档位；沿用父路由时，省略则保留父级 effort。

## setup-pstack

1. 用 `pstack_models` 发现可用路由。检测不到时请用户提供其可用路由。通过 `pstack_roles` 查询角色名称以及每个角色接受单条路由还是有序列表。
2. 定位角色文件 `$DSH_HOME/pstack/models.json`。使用 DSH 环境的家目录，`DSH_HOME` 未设置或为空白时默认为 `~/.dsh`。如果 JSON 已存在，读取其中的路由和预算作为当前选择。缺失的角色继承父路由。
3. 展示拟保存的角色和预算，请用户确认。保留用户未改动的选择。调整预算时，以 `large`（`xhigh`）、`medium`（`high`）或 `small`（`medium`）为目标，选择最接近且不超过目标的可用推理强度。路由不可用时指出该项，请用户换路由或选择继承。面板的每条配置对应一位候选，Arena 的交叉评审池则是为一位评审提供的有序列表。
4. 将整份已确认的文档保存到 `$DSH_HOME/pstack/models.json`。目录缺失时创建它。使用 `version: 2`、可选的 `budget` 字符串，以及以结构化条目数组为值的 `roles` 对象。示例用占位路由标识展示两种条目。

   ```json
   {
     "version": 2,
     "budget": "small (medium)",
     "roles": {
       "bug-fix": [{ "kind": "route", "provider": "example-provider", "model": "example-model", "effort": "medium" }],
       "judgment and prose": [{ "kind": "inherit", "alias": "inherit-parent" }]
     }
   }
   ```

5. 再次调用 `pstack_roles`，按顺序比对各修改角色返回的路由和已确认的选择。文件的 `effort` 对应返回结果的 `reasoning_effort`，继承条目按 `inherit` 标记核对。写入和回读一致后报告成功。写入或回读失败时，说明失败并提供插件配置里的**角色模型**入口。

## Paths

| Cursor | DeepSeek Harness |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | 项目技能位于 `.dsh/skills/` 或 `.agents/skills/`；用户技能位于 `$DSH_HOME/skills/` 或 `$DSH_AGENTS_HOME/skills/`。随包 pstack 技能位于 `<pstack>/skills/`，通过读取 `SKILL.md` 加载。 |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | 在 `SKILL.md` 旁解析包资源；插件 manifest 是 `package.json` 的 `dsh` 段。 |
| `.cursor/rules/*.mdc`, always-applied rules | `AGENTS.md` 兼容链。DeepSeek Harness 不读取 `.mdc`。 |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | 包内存在该文件时使用 `<pstack>/<path>`。读取本地副本，需要链接时给用户公开 URL。 |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `$DSH_HOME/sessions/<workspace-key>/<session-id>/`。可选 session search 增加面向模型的搜索工具。 |

## Local replacements

| Cursor | DeepSeek Harness |
| --- | --- |
| `create-skill` | 用 vendored `writing-for-agents` 技能创建或评审技能，再直接写并校验 `SKILL.md`。 |
| `/deslop` | 用 vendored `deslop` 技能处理代码噪声；`unslop` 只处理 prose。 |
| `/loop` | 自动继续用 `create_goal`，定时心跳用 `schedule_create`，可观察事件用后台 `bash` watcher。 |
| `/automate` | 用 `writing-for-agents` 把已验证的工作模式写成个人技能；历史搜索不可用时用可用的会话证据。 |
| `control-ui`, `control-cli`, `cursor-team-kit` | 使用 vendored 指令技能；浏览器或 PTY 依赖写在其 `SKILL.md`。 |

## Cursor-only features

跳过步骤时，写明 `Skipped in DeepSeek Harness: <step>. <reason>.`，然后继续，不追问或重试。后续步骤需要缺失的产物时，保留占位符，并在这条说明中点名。跳过不算通过。

| Cursor | DeepSeek Harness |
| --- | --- |
| Cursor Automations, routines, webhooks, `SendToUser` secrets | 按行跳过。步骤适合时改用本地调度或后台工作。 |
| Bugbot | 把 PR 评论当普通 review thread，使用步骤给出的 `gh` 命令；没有检查或评论时跳过启动或等待 Bugbot。 |
| Cursor cloud agents | 把 `environment: "cloud"` 映射到本地工作树；需要云机器的步骤跳过。 |
| A built-in PR tool | 用 `bash` 里的步骤 `gh` 命令；这不是跳过，不写跳过行。 |
| Cursor Projects | 按行跳过；没有持久云 Project 协调器。 |
