# pstack in DeepSeek Harness

pstack skills use Cursor names. In DeepSeek Harness, map each Cursor name from the skill with the tables below. `<pstack>` means the folder that holds `skills/` and `docs/`.

Use the calling interface DSH provides for each mapped tool:

- Listed as a tool: call it directly.
- Exposed through another tool: follow that tool's instructions to invoke the mapped capability.
- No available calling interface: follow the replacement or skip instructions in that row.

## Tools

| Cursor | DeepSeek Harness |
| --- | --- |
| `Task` | `subagent` starts a fresh child and returns its name at once; `subagent_fork` seeds the child with the conversation instead. Put the task in `prompt` and the label in `description`; a child starts in the caller's workspace directory, and Subagent fields covers the Cursor fields with no native argument. |
| `AskQuestion` | `ask_user_question` asks the user; a live child keeps questions in its result for the parent to ask. Use plain text when the tool is absent. |
| Open a todolist | `todo_write` replaces the whole list and has no `skipped` status. Keep a skipped step visible as `skip: <reason> - <step>` and mark it `completed`. |
| Run another pstack skill (`/name` or "the **name** skill") | `skill` loads a catalog skill by exact name. A skill with `disable-model-invocation: true` is hidden from `skill`, so `read` `<pstack>/skills/<name>/SKILL.md`; a user `/name` gesture injects the skill directly, so do not call `skill` again. |
| `Grep`, `Glob` | `grep` and `glob` are native tools; use ripgrep syntax for `grep`. Use `bash` with `rg` only when the session has neither. |

## Subagent fields

| Cursor | DeepSeek Harness |
| --- | --- |
| `subagent_type: generalPurpose` | No such field; omit it. The child is the plain `subagent`, and the task goes in `prompt`. |
| `poteto-agent`, `comment-sicko` | No native presets. Read `<pstack>/agents/<name>.md` and pass it as `prompt`, or write the role yourself. |
| The `model:` line in `poteto-agent`'s file | It holds a Cursor slug. No DSH field consumes it; ignore it and use the delegation tool's `provider`/`model` arguments when available, otherwise let the child inherit the parent route. |
| `readonly: true` | No sandbox argument. Put "do not edit files" in `prompt`, rely on the session permission mode, and check `git status` afterward. |
| `readonly: false` | Omit; a child under the session permission mode can write. |
| `environment: "cloud"` | No cloud agents. When a worktree tool such as `enter_worktree` is available, enter a worktree and work there; otherwise skip with the line. |
| `environment: "local"` | Omit the argument. A local child starts in the caller's workspace directory on the DSH Host. |
| `cloud_base_branch: <b>` | No such field. Pass `<b>` as `enter_worktree.from`; otherwise tell the child to check out `<b>` first. |
| `run_in_background: true` | Omit. `subagent` returns its name immediately and notifies on completion; there is no background flag. |
| `resume` | `send_message` continues the child by `agent`, its name from `list_agents` or its Session id; a running child takes the message at its next step and an idle one resumes. `interrupt_agent` takes the same `agent`, but built-in presets disable it, so treat interruption as unavailable there. Spawn a new `subagent` only when it stopped permanently. |
| `file_attachments` | No such field. List the real paths in `prompt`; the child reads them with `read`. |

## Models

| Cursor | DeepSeek Harness |
| --- | --- |
| `claude-<family>-<version>-<effort>[-fast]`, such as `claude-opus-5-5-xhigh` | Split it into `provider`, `model`, and `reasoning_effort`, and drop `-fast`. The arguments appear only when the delegation tool enables model selection, and they take effect only when the host settings allow that route; with selection disabled the call is rejected and the child stays on the parent route. Discover ids with `list_subagent_models` when the tool offers it; when discovery or selection is unavailable, omit the arguments and say the child inherits the parent route. |
| A `gemini-*` or other non-Claude slug | Pick the closest advertised route. If none matches, omit `provider` and `model` so the child inherits the parent route, and say so. |
| `auto` or `inherit-parent` | Omit `provider`, `model`, and `reasoning_effort`; the child inherits the parent route. |
| The `pstack-models.mdc` rule, `~/.cursor/rules/pstack-models.mdc` | Base DeepSeek Harness has no `.mdc` rules directory and never loads one. The pstack role file is `$DSH_HOME/pstack/models.json`; base DeepSeek Harness does not read it, so read it yourself before delegation when it exists. |
| A role value `<model> <effort>`, such as `opus high` | Use the structured route object described under setup-pstack; never join or split a `provider/model` string. |

## setup-pstack

Use `$DSH_HOME/pstack/models.json` for `/setup-pstack`'s load and save steps. DSH home defaults to `~/.dsh`.

1. Discover available routes with `list_subagent_models`, or ask the user for routes when discovery is unavailable. Follow the role and budget choices in `/setup-pstack` using confirmed routes and advertised efforts.
2. Save the confirmed choices as a complete JSON document with `version: 2`, an optional `budget` string, and a `roles` object. Each role maps to an ordered array of `{ kind: "route", provider, model, effort? }` or `{ kind: "inherit", alias: "inherit-parent" }` entries. `"auto"` is also an inherit alias. Preserve existing choices the user leaves alone. A missing role inherits the parent route.
3. Read the saved JSON and confirm that the role entries match the choices before reporting success.

## Paths

| Cursor | DeepSeek Harness |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | Project skills live in `.dsh/skills/` or `.agents/skills/`; user skills live in `$DSH_HOME/skills/` or `$DSH_AGENTS_HOME/skills/`. |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | A profile is `$DSH_HOME/profiles/<name>/`, holding `cordis.patch.yml`; a plugin manifest is the `dsh` section of its `package.json`. |
| `.cursor/rules/*.mdc`, always-applied rules | General rules use the `AGENTS.md` chain; DeepSeek Harness never reads `.mdc`. Project `AGENTS.md`/`AGENTS.local.md` (`CLAUDE.md` accepted) plus `$DSH_HOME/AGENTS.md`. |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when the file exists. Read the local copy and never fetch it; give the user the URL when needed. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `$DSH_HOME/sessions/<workspace-key>/<session-id>/`, one log per session. Optional session search adds model-facing search tools. |

## Cursor-only features

For a skipped step, write `Skipped in DeepSeek Harness: <step>. <reason>.` and continue without asking or retrying. If a later step needs the missing output, leave a placeholder and name it in that notice. A skipped step is not a passed step.

| Cursor | DeepSeek Harness |
| --- | --- |
| Cursor Automations: routines, `update_state` routine calls, `api2.cursor.sh/automations` webhooks, routine wakes, and `SendToUser` secret requests | Skip with the line. |
| Bugbot | Treat PR comments as ordinary review threads and use the step's `gh` command; skip starting or waiting for Bugbot when there is no check or comment. |
| Cursor cloud agents | Map `environment: "cloud"` to a local worktree; skip steps that need the cloud machine itself. |
| A built-in PR tool | Use the step's `gh` command through `bash`; that is not a skip, so write no line. |
