# DeepSeek Harness 中的 pstack

pstack 技能使用 Cursor 名称。在 DeepSeek Harness 中，用下面的表格映射技能中的每个 Cursor 名称。`<pstack>` 指已安装的 `dsh-pstack` 包中存放 `skills/` 和 `docs/` 的目录。

按 DSH 提供的入口调用表中的工具：

- 工具列表中有该名称：直接调用。
- 通过其他工具提供：按该工具的说明调用对应能力。
- 没有可用入口：按对应行的说明替代或跳过。

## 工具

| Cursor | DeepSeek Harness |
| --- | --- |
| `Task` | `subagent` 启动一个全新子代理并立即返回它的名称；`subagent_fork` 改为让子代理继承当前对话。把任务写进 `prompt`，把标签写进 `description`；子代理在调用方的工作目录启动，没有原生参数的 Cursor 字段见“子代理字段”。 |
| `AskQuestion` | `ask_user_question` 向用户提问；子代理把问题留在结果里，由父代理询问。工具不存在时用纯文本提问。 |
| Open a todolist, or copy steps into the todolist tool | 用 `todo_write` 打开列表或把步骤写入列表；它替换整个列表，且没有 `skipped` 状态。把跳过的步骤保留为 `skip: <reason> - <step>` 并把状态标为 `completed`。 |
| Run another pstack skill (`/name` or "the **name** skill") | `skill` 按精确名称加载目录中的技能。带 `disable-model-invocation: true` 的技能对 `skill` 隐藏，所以用 `read` 读取 `<pstack>/skills/<name>/SKILL.md`；用户 `/name` 手势会直接注入技能，不要再调用 `skill`。 |
| `Grep`, `Glob` | `grep` 和 `glob` 是原生工具，`grep` 使用 ripgrep 语法。只有会话两者都没有时，才用 `bash` 运行 `rg`。 |

## 子代理字段

| Cursor | DeepSeek Harness |
| --- | --- |
| `subagent_type: generalPurpose` | 没有这个字段；省略它。子代理就是普通的 `subagent`，任务写进 `prompt`。 |
| `poteto-agent`, `comment-sicko` | 没有原生预设。读取 `<pstack>/agents/<name>.md` 并作为 `prompt` 传入，或自己写出角色说明。 |
| `poteto-agent` 文件里的 `model:` 行 | 它保存的是 Cursor slug。DSH 没有字段消费它；忽略它，委派工具提供 `provider`/`model` 参数时使用这些参数，否则让子代理继承父级路由。 |
| `readonly: true` | 没有沙箱参数。在 `prompt` 写“不要编辑文件”，依赖会话权限模式，并在事后检查 `git status`。 |
| `readonly: false` | 省略；在会话权限模式下子代理可写。 |
| `environment: "cloud"` | 没有云代理。有 `enter_worktree` 这类工作树工具时，进入工作树并在其中工作；否则写跳过行。 |
| `environment: "local"` | 省略该参数。本地子代理在调用方位于 DSH 宿主上的工作目录启动。 |
| `cloud_base_branch: <b>` | 没有这个字段。把 `<b>` 作为 `enter_worktree.from` 传入；否则告诉子代理先 checkout `<b>`。 |
| `run_in_background: true` | 省略。`subagent` 立即返回它的名称并在完成时通知；没有后台开关。 |
| `resume` | `send_message` 按 `agent` 继续子代理，值取 `list_agents` 里的名称或它的会话 id；运行中的子代理在下一步收到消息，空闲的会恢复。`interrupt_agent` 也用同一个 `agent`，但内置 preset 禁用了它，这种情况下视为无法中断。只有它永久停止时才新建 `subagent`。 |
| `file_attachments` | 没有这个字段。把真实路径列在 `prompt` 里；子代理用 `read` 读取它们。 |

## 模型

| Cursor | DeepSeek Harness |
| --- | --- |
| `claude-<family>-<version>-<effort>[-fast]`, such as `claude-opus-5-5-xhigh` | 委派工具支持模型选择时，分别传入 `provider`、`model` 和可选的 `reasoning_effort`，去掉 `-fast`。DSH 核验宿主允许列表，宿主设置关闭时只允许父级路由。可用时用 `list_subagent_models` 发现 id，发现或选择不可用时按下方规则省略路由参数。 |
| A `gemini-*` or other non-Claude slug | 选最接近的已公布路由。没有匹配时说明情况，并省略路由参数。 |
| `auto` or `inherit-parent` | 省略 `provider`、`model` 和 `reasoning_effort`。内建 spawn 工具优先采用宿主配置的默认子代理路由，未配置时继承父级路由。 |
| The `pstack-models.mdc` rule, `~/.cursor/rules/pstack-models.mdc` | 用 `$DSH_HOME/pstack/models.json` 保存角色选择。文件存在时由调用方在委派前读取，未配置的角色省略路由参数。 |
| A role value `<model> <effort>`, such as `opus high` | 工具支持模型选择时，分别传入 `provider`、`model` 和可选的 `reasoning_effort`。 |

## setup-pstack

`$DSH_HOME` 默认为 `~/.dsh`。

1. 用 `list_subagent_models` 发现可用路由，发现不可用时请用户提供路由。根据可用路由和已公布的推理强度确认角色及预算选择。
2. 能识别现有角色文件的格式时，沿用该格式保存已确认的变更，保留未改动的选择。读回 JSON 核对变更后再报告成功。
3. 文件缺失或格式未知时，展示已确认的选择，并说明尚未保存。

## 路径

| Cursor | DeepSeek Harness |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | 项目技能放在 `.dsh/skills/` 或 `.agents/skills/`；用户技能放在 `$DSH_HOME/skills/` 或 `$DSH_AGENTS_HOME/skills/`。 |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | profile 是 `$DSH_HOME/profiles/<name>/`，包含 `cordis.patch.yml`；插件 manifest 是 `package.json` 的 `dsh` 段。 |
| `.cursor/rules/*.mdc`, always-applied rules | 通用规则使用 `AGENTS.md` 链；DeepSeek Harness 从不读取 `.mdc`。项目 `AGENTS.md`/`AGENTS.local.md`（接受 `CLAUDE.md`），以及 `$DSH_HOME/AGENTS.md` 和 `$DSH_AGENTS_HOME/AGENTS.md`。 |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | 包内存在该文件时使用 `<pstack>/<path>`。读取本地副本，需要链接时给用户公开 URL。技能中的相对路径，以该技能 `SKILL.md` 所在目录为基准解析。 |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `$DSH_HOME/sessions/<project-key>/<session-id>/`，每个会话一个日志。可选 session search 增加模型可见的搜索工具。 |

## Cursor 专属功能

跳过步骤时，写明 `Skipped in DeepSeek Harness: <step>. <reason>.`，然后继续，不追问或重试。后续步骤需要缺失的产物时，保留占位符，并在这条说明中点名。跳过不算通过。

| Cursor | DeepSeek Harness |
| --- | --- |
| Cursor Automations: routines, `update_state` routine calls, `api2.cursor.sh/automations` webhooks, routine wakes, and `SendToUser` secret requests | 用跳过行。 |
| Bugbot | 把 PR 评论当作普通 review thread，使用步骤给的 `gh` 命令；没有 check 或评论时跳过启动或等待 Bugbot。 |
| Cursor cloud agents | 把 `environment: "cloud"` 映射到本地 worktree；跳过需要云机器本身的步骤。 |
| A built-in PR tool | 通过 `bash` 使用步骤给的 `gh` 命令；这不是跳过，不要写跳过行。 |
