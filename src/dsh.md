# pstack in DeepSeek Harness

pstack skills use Cursor names. In DeepSeek Harness, map each Cursor name in a skill with the tables below. `<pstack>` means the folder that holds `skills/` and `docs/` in the installed `dsh-pstack` package.

Use the calling interface DSH provides for each mapped tool:

- Listed as a tool: call it directly.
- Exposed through another tool: follow that tool's instructions to invoke the mapped capability.
- No available calling interface: follow the replacement or skip instructions in that row.

## Plugin tools

| Tool | Purpose |
| --- | --- |
| `pstack_subagent` | Start one subagent per call and report completion by notice. It is not a background job; do not wait for it with `job_output`. |
| `pstack_interrupt` | Stop one pstack child's current turn by the name from `list_agents` or its Session id. Built-in presets disable native `interrupt_agent`, so this is the interruption path. |
| `pstack_models` | List the `provider`, `model`, and `reasoning_effort` routes the deployment serves for setup discovery. It does not read the role file; role lookups use `pstack_roles`. A listed route can still fail at call time. |
| `pstack_roles` | Report each role's configured routes, served `efforts`, and defaults. Use it for every role-to-model lookup and for selecting a model for `pstack_subagent`. |

## Tools

| Cursor | DeepSeek Harness |
| --- | --- |
| `Task` | Use `pstack_subagent` once per child in one message. Use its tool schema for arguments and §Models for route selection. If pstack restricts subagent model selection for the calling Session, pass a configured `provider` and `model` pair from `pstack_roles` or omit both to inherit the parent route. |
| `AskQuestion` | `ask_user_question` accepts a batch of questions with options and free input. Only a live root agent has a human answerer; a delegated child keeps questions in its result. Use plain text when the tool is absent. |
| Open a todolist, or copy steps into the todolist tool | `todo_write` opens a list or copies steps into it by replacing the whole list; it has no `skipped` status. Keep a skipped step visible in `content` as `skip: <reason> - <step>` and mark it `completed`. |
| Run another pstack skill (`/name` or "the **name** skill") | Use native `skill` for catalog skills; a user `/name` gesture injects the skill directly. For an upstream pstack skill hidden by `disable-model-invocation: true`, read `<pstack>/skills/<name>/SKILL.md`. Built-in help is `poteto-help`. |
| `Grep`, `Glob` | `grep` and `glob` are native; use `bash` with `rg` only when neither exists. |

## Subagent fields

| Cursor | DeepSeek Harness |
| --- | --- |
| `subagent_type: generalPurpose` | `agent_preset: "general"` (the default) joins the parent preset and inherits its tools. |
| `poteto-agent`, `comment-sicko` | `agent_preset: "poteto-agent"` or `agent_preset: "comment-sicko"`. These are agent presets, not `subagent_type` values. |
| The `model:` line in `poteto-agent`'s file | It holds a Cursor slug. Ignore it; choose `provider`, `model`, and `reasoning_effort` from `pstack_roles`, or omit them to inherit the parent route. |
| `readonly: true` | `agent_preset: "readonly"` gives the child a read-only sandbox. Use `general` when the child must write. |
| `readonly: false` | `agent_preset: "general"`. |
| `environment: "cloud"` | No cloud agents. Use `enter_worktree` when available to work in a local worktree; otherwise skip with the line. |
| `environment: "local"` | Omit the argument. The child starts in the caller's working directory on the DSH Host. |
| `cloud_base_branch: <b>` | Pass `<b>` as `enter_worktree.from`; otherwise tell the child to check out `<b>`. |
| `run_in_background: true` | Omit; the child is managed (Plugin tools). |
| `resume` | Use native `send_message`, addressing the pstack child by the name `list_agents` reports or by its Session id. Start a new `pstack_subagent` only when it stopped permanently. |
| `file_attachments` | List the real paths in `prompt`; the child reads them with `read`. |

## Agent Teams

When the session enables Agent Teams, every `pstack_subagent` child is a teammate, and the shared task board is optional.

Use the board when the work is shared or durable: two or more children feed one deliverable, steps must run in order, another member takes over, or the Lead tracks the task after the child returns. A single child whose result the Lead consumes once stays off the board.

On the board path, create the task first, start the child with a `name`, reassign the task to that name, and put the task id in the child prompt. Re-read the task before every update. Only the owner completes it. Reassign it to the Lead before the Lead finishes it. `pstack_roles` reports model routes, not Team members.

## Models

| Cursor | DeepSeek Harness |
| --- | --- |
| `claude-<family>-<version>-<effort>[-fast]`, such as `claude-opus-5-5-xhigh` | Drop `-fast`. Read the role's `provider`, `model`, and `reasoning_effort` from `pstack_roles`, and use an advertised effort when you change it. |
| A `gemini-*` or other non-Claude slug | For a model explicitly requested for the task, choose the closest advertised route or omit the route to inherit the parent. Say which you chose. |
| `auto` or `inherit-parent` | Omit the route; the child inherits the parent route. |
| The `pstack-models.mdc` rule, `~/.cursor/rules/pstack-models.mdc` | Use `pstack_roles` for every role lookup and configuration check. Each call reads `$DSH_HOME/pstack/models.json`. An empty role or inherit entry uses the parent route even when the skill lists a Cursor default, so omit `provider`, `model`, and `reasoning_effort`. |
| A role value `<model> <effort>`, such as `opus high` | Use the structured route from `pstack_roles`. For ordered role lists, preserve the order and apply the skill's selection rules. |

When the child route changes, omitting `reasoning_effort` uses the target model's default. Keeping the parent route also keeps its effort unless explicitly overridden.

## Paths

| Cursor | DeepSeek Harness |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | Project skills live in `.dsh/skills/` or `.agents/skills/`; user skills live in `$DSH_HOME/skills/` or `$DSH_AGENTS_HOME/skills/`. Packaged pstack skills live under `<pstack>/skills/` and load by reading their `SKILL.md`. |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | Resolve package resources beside their `SKILL.md`; a plugin manifest is the `dsh` section of its `package.json`. |
| `.cursor/rules/*.mdc`, always-applied rules | The `AGENTS.md`-compatible chain. DeepSeek Harness never reads `.mdc`. |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when the package ships it. Read the local copy and give the user the public URL when needed. Resolve relative paths in a skill from the directory containing that skill's `SKILL.md`. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `$DSH_HOME/sessions/<project-key>/<session-id>/`. Optional session search adds model-facing search tools. |

## Local replacements

| Cursor | DeepSeek Harness |
| --- | --- |
| `create-skill` | Use the vendored `writing-for-agents` skill to create or review a skill, then write and validate its `SKILL.md` directly. |
| `/deslop` | Use the vendored `deslop` skill for code slop; `unslop` is only for prose. |
| `/loop` | Use `create_goal` for automatic continuation, `schedule_create` for a timed heartbeat, or a background `bash` watcher for observable events. |
| `control-ui`, `control-cli`, `cursor-team-kit` | Use the vendored instruction skills; their browser or PTY requirements are stated in their own `SKILL.md`. |

## Cursor-only features

For a skipped step, write `Skipped in DeepSeek Harness: <step>. <reason>.` and continue without asking or retrying. If a later step needs the missing output, leave a placeholder and name it in that notice. A skipped step is not a passed step.

| Cursor | DeepSeek Harness |
| --- | --- |
| Cursor Automations, `/automate`, routines, webhooks, and `SendToUser` secrets | Skip with the line. Use local scheduling or background work where it fits the step. |
| Bugbot | Treat PR comments as ordinary review threads and use the step's `gh` command; skip starting or waiting for Bugbot when there is no check or comment. |
| Cursor cloud agents | Map `environment: "cloud"` to a local worktree; skip steps that need the cloud machine itself. |
| A built-in PR tool | Use the step's `gh` command through `bash`; that is not a skip, so write no line. |
| Cursor Projects | Skip with the line; there is no persistent cloud Project coordinator. |
