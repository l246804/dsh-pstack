# DSH 适配判定依据

本文件记录 `dsh.md` 每个替换项背后的 DSH 事实和可复查位置，不记录移植实现、插件建议、角色设计或推测结论。

核查运行时为 DSH `0.4.1-alpha.1`。下列包路径均相对该运行时安装目录的 `node_modules/`，表内省略官方包的 `@deepseek-ai/` 前缀，符号名用于定位源码。工具名称也可表示 PTC 的 SDK 绑定。`dsh-tool-registry-ptc` 的 `PtcToolRegistry.getAll` 暴露 `run_code`，`bindings` 与 `renderSdk` 提供程序内可调用项。

## Tools

| dsh.md 行 | DSH 证据 |
| --- | --- |
| `Task` | `dsh-tool-subagent` 的 `src/index.ts` `apply`：工具默认名 `subagent`，参数 `description`/`name`/`prompt` 及启用模型选择时的可选 `provider`/`model`/`reasoning_effort`（`agent_preset` 仅在配置白名单时出现），无 `cwd`，立即返回名称；`subagent_fork` 由 `toolName` 另注册；`dsh-tool-subagent-control` 提供 `send_message`/`interrupt_agent`/`list_agents`/`wait_agent` |
| `AskQuestion` | `dsh-tool-ask-user` 的 `src/index.ts` `apply` 与 `src/timed.ts`：`questions`（`id`/`question`/`header`/`options`/`multi_select`）与答案的 `selected`/`custom`、timed 模式的 `pending`；`dsh-user-questions/src/index.ts` 的 `UserQuestionService` 以 `DELEGATED_CALLER` 拒绝 live child；`dsh-base` 不挂该工具（只挂 `dsh-user-questions` 服务），Web `standard`/`ptc` preset 才挂（`dsh-sdk-app` 在宿主平面挂） |
| Open a todolist | `dsh-tool-todo` 的 `src/index.ts` `apply` 与 `STATUSES`：`todo_write` 整表替换，状态仅 `pending`/`in_progress`/`completed`，无 `skipped` |
| Run another pstack skill | `dsh-tool-skill/src/index.ts` 的 `apply`、`invokedSkillNames`；`dsh-skill/src/index.ts` 的 `isModelInvocable` 门控模型调用；`dsh-skill-filesystem/src/index.ts` 的 `parseSkillFile`/`parseInvocationPolicy` 解析 `disable-model-invocation`/`user-invocable` 得到 `modelInvocable`/`userInvocable`，旧键 `disableModelInvocation`/`modelInvocable`/`userInvocable` 出现即报错；`/name` 用户手势直接注入 |
| `Grep`, `Glob` | `dsh-tool-fs-search` 的 `src/glob.ts` 与 `src/grep.ts`：注册 `glob`、`grep`，`grep` 用 ripgrep 正则 |

## Subagent fields

| dsh.md 行 | DSH 证据 |
| --- | --- |
| `subagent_type: generalPurpose` | `dsh-tool-subagent` 参数表无 `subagent_type`；子代理类型由所挂 provider 决定 |
| `poteto-agent`, `comment-sicko` | 同包 `src/preset-selection.ts` 的 `SubagentPresetSelection` 读取 `agentPreset`/`allowedAgentPresets`；仅部署显式配置非空白名单时才开放 `agent_preset`，并需要 `agentPresets` 服务；内置 preset 不提供这两个角色名 |
| The `model:` line in `poteto-agent`'s file | `dsh-tool-subagent` 参数表没有 `model:` 字段；读取 agent 文件时忽略该 frontmatter，路由只由 `provider`/`model`/`reasoning_effort` 或父级继承决定 |
| `readonly: true` | 同包无 sandbox 参数；写入限制由 `dsh-sandbox-policy` 与 `dsh-permission-presets` 决定 |
| `readonly: false` | 同上；无 writable 字段，受会话权限模式约束 |
| `environment: "cloud"` | 同包无 cloud 字段；`dsh-experimental-tool-worktree/src/index.ts` 的 `apply` 注册 `enter_worktree`/`exit_worktree`，`dsh-experimental-worktree/src/index.ts` 的配置 `directory` 默认为 `.agents/worktrees` |
| `environment: "local"` | `dsh-tool-subagent/src/index.ts` 的 `apply` 注册 `host: 'independent'` 的 `subagent`，工具参数无 `cwd`。`dsh-subagent/src/manager.ts` 的 `resolveDirectory` 经 `dsh-working-directory` 的 `ensure` 读取调用方在宿主上的工作目录。 |
| `cloud_base_branch: <b>` | 同包无该字段；`enter_worktree` 用 `from` 指定本地基线 |
| `run_in_background: true` | 同包无后台字段；工具立即返回名称，运行时在完成时通知 |
| `resume` | `dsh-tool-subagent-control` 的 `send_message`/`interrupt_agent` 参数都是 `agent`（名称或会话 id）。内置 preset 把 `tool-subagent-control` 的 `config.interrupt` 设为 `false`，服务层仍提供 `interrupt` API。 |
| `file_attachments` | 同包无附件字段；路径只能列在 `prompt`，由子代理用 `read` 读取 |

## Models

| dsh.md 行 | DSH 证据 |
| --- | --- |
| `claude-<family>-<version>-<effort>[-fast]` | `dsh-tool-subagent` 的 `Config.modelSelection`/`modelDiscovery` 与参数 `provider`/`model`/`reasoning_effort`；`list_subagent_models` 仅在 `modelDiscovery: true` 时注册（`dsh-base/cordis.patch.yml` 的 `tool-subagent` 未设该键，`dsh-web-app/presets/{standard,ptc}.patch.yml` 显式启用，`dsh-sdk-preset/presets/{standard,ptc}.patch.yml` 同；`chat`/`minimal` 不启用）；授权路由每次调用读 Host 设置（`src/model-selection-settings.ts` 的 `SubagentModelSelectionConfig.allowedRoutes()`），未开启时 `src/model-selection.ts` 的 `assertAllowedModelSelection` 只允许父级路由；`reasoning_effort` 必须与 `provider`/`model` 同时给 |
| `gemini-*` 等非 Claude slug | `list_subagent_models` 公布宿主授权的路由与可用档位，先从中找匹配项，否则按下行省略路由参数 |
| `auto` / `inherit-parent` | `dsh-tool-subagent/src/index.ts` 的 `settingsDefaultRoute` 在省略路由参数、工具启用模型选择且工具与 provider 均无路由默认值时，读取 `SubagentModelSelectionConfig.defaultRoute()`（`src/model-selection-settings.ts` 的 `defaultModel` 配置）；内建 spawn 工具由此采用宿主默认子代理路由，未配置时回退父级。宿主授权开关 `allowedRoutes()` 只管显式选择，与该默认值独立。 |
| `pstack-models.mdc` / `~/.cursor/rules/pstack-models.mdc` | `dsh-agent-instructions/src/config.ts` 的 `DEFAULT_INSTRUCTION_FILE_CANDIDATES` 与 `DEFAULT_LOCAL_INSTRUCTION_FILE_CANDIDATES` 定义 AGENTS 链；`dsh-base` 无 `.mdc` rules 目录，也不读 `$DSH_HOME/pstack/models.json` |
| 角色值 `<model> <effort>` | `dsh-tool-subagent` 的 `provider`、`model`、`reasoning_effort` 三个独立参数 |

## setup-pstack

| dsh.md 行 | DSH 证据 |
| --- | --- |
| DSH 家目录默认值 | `dsh-home-paths/src/index.ts` 的 `resolveDshHome` 将 `$DSH_HOME` 默认设为 `~/.dsh`。 |
| 模型发现与可用推理强度 | `dsh-tool-subagent` 的 `list_subagent_models` 受 `modelDiscovery` 控制。`dsh-base` 不注册，Web `standard`/`ptc` preset 与 `dsh-sdk-preset` 对应 preset 注册；`chat`/`minimal` 不启用。 |
| 更新和回读已有角色文件 | 原生会话可以用文件工具读取和更新普通 JSON 文件，再回读核对。模型路由仍由原生委派工具及宿主设置决定，见上方 Models。 |

## Paths

| dsh.md 行 | DSH 证据 |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | `dsh-skill-filesystem/src/index.ts` 的 `FileSystemSkillProvider.roots` 扫描 `.dsh/skills`、`.agents/skills`；`dsh-home-paths` 的 `resolveDshHome`/`resolveAgentsHome`（默认 `~/.agents`） |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `dsh-app-boot/src/profile.ts` 的 `PROFILES_DIR`/`PROFILE_PATCH_FILENAME`；`dsh-package-manifest/src/types.ts` 的 `DshPackageManifest`/`DshManifest` |
| `.cursor/rules/*.mdc`, always-applied rules | `dsh-agent-instructions` 的 `AGENTS.md`/`AGENTS.local.md`/`CLAUDE.md`/`CLAUDE.local.md` 链与 `$DSH_HOME/AGENTS.md`、`$DSH_AGENTS_HOME/AGENTS.md`（`files.ts` 的 `executionHostHomeFiles` 与 `render.ts` 的 `USER_GLOBAL_DIRECTORIES`） |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `dsh-skill-filesystem/src/index.ts` 的 `get`/`directoryBase` 把 `resourceBase` 设为技能文件所在目录（`discover.ts` 的目录条目 `directory`）；`dsh-skill/src/index.ts` 的 `renderSkillContent` 输出 `<skill_content>`，其中的 `<skill_resources>` 段由 `renderResourceHint` 给出 `Base directory for this skill: <path>` 并要求相对路径按该目录解析，随后才是 `<skill_instructions>` 段。生成器的本地复制目标，不涉及运行时下载 |
| `~/.cursor/projects/<slug>/agent-transcripts/` | `dsh-session-persistence-jsonl` 的 `src/format.ts` `projectDir`/`sessionDir`/`logPath`：根目录默认为 `$DSH_HOME/sessions`（`dsh-base/cordis.patch.yml` 的 `dshHomePath('sessions')`），项目目录为规范化 cwd 的 `--<normalized-cwd>--`（无 cwd 为 `_no-cwd`），当前 `SESSION_FORMAT_VERSION=4`，默认 zstd 生成 `session.v4.jsonl.zstd`；可选 `dsh-experimental-session-search` 经 `dsh-tool-session-query` 提供 `session_search` 等工具 |

## Cursor-only features

| dsh.md 行 | DSH 证据 |
| --- | --- |
| Cursor Automations: routines, `update_state`, webhooks, routine wakes, `SendToUser` secrets | `dsh-official-bundles` 与 `dsh-base` 没有对应运行时；`dsh-tool-schedule` 的 `schedule_create` 只是本地定时，不接收 Cursor webhook |
| Bugbot | 没有 Bugbot 服务；GitHub PR 只是普通 review thread，可用宿主 `gh` 操作 |
| Cursor cloud agents | `dsh-tool-subagent` 无云代理；可选 `dsh-experimental-tool-worktree` 提供本地 `enter_worktree`/`exit_worktree` |
| 内置 PR 工具 | 没有内置 PR 工具；由宿主 `gh` 通过 `bash` 执行，可选择性启用 `dsh-experimental-forge-bundle` |
