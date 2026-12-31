# pstack in DeepSeek Harness

pstack skills use Cursor names. In DeepSeek Harness, map each Cursor name from the skill with the tables below. `<pstack>` means the folder that holds `skills/` and `docs/` in the installed `dsh-pstack` package.

Use the calling interface DSH provides for each mapped tool:

- Listed as a tool: call it directly.
- Exposed through another tool: follow that tool's instructions to invoke the mapped capability.
- No available calling interface: follow the replacement or skip instructions in that row.

## Tools

| Cursor | DeepSeek Harness |
| --- | --- |
| `Task` | `subagent` starts a fresh child and returns its name at once; `subagent_fork` seeds the child with the conversation instead. Put the task in `prompt` and the label in `description`; a child starts in the caller's working directory, and Subagent fields covers the Cursor fields with no native argument. |
| `AskQuestion` | `ask_user_question` asks the user; a live child keeps questions in its result for the parent to ask. Use plain text when the tool is absent. |
| Open a todolist, or copy steps into the todolist tool | Use `todo_write` to open a list or copy steps into it; it replaces the whole list and has no `skipped` status. Keep a skipped step visible as `skip: <reason> - <step>` and mark it `completed`. |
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
| `environment: "local"` | Omit the argument. A local child starts in the caller's working directory on the DSH Host. |
| `cloud_base_branch: <b>` | No such field. Pass `<b>` as `enter_worktree.from`; otherwise tell the child to check out `<b>` first. |
| `run_in_background: true` | Omit. `subagent` returns its name immediately and notifies on completion; there is no background flag. |
| `resume` | `send_message` continues the child by `agent`, its name from `list_agents` or its Session id; a running child takes the message at its next step and an idle one resumes. `interrupt_agent` takes the same `agent`, but built-in presets disable it, so treat interruption as unavailable there. Spawn a new `subagent` only when it stopped permanently. |
| `file_attachments` | No such field. List the real paths in `prompt`; the child reads them with `read`. |

## Models

| Cursor | DeepSeek Harness |
| --- | --- |
| `claude-<family>-<version>-<effort>[-fast]`, such as `claude-opus-5-5-xhigh` | With model selection available, pass separate `provider`, `model`, and optional `reasoning_effort`, dropping `-fast`. DSH checks the host allowlist and permits only the parent route when the host setting is off. Discover ids with `list_subagent_models` when available, and omit the route arguments as described below when discovery or selection is unavailable. |
| A `gemini-*` or other non-Claude slug | Pick the closest advertised route. If none matches, report that and omit the route arguments. |
| `auto` or `inherit-parent` | Omit `provider`, `model`, and `reasoning_effort`. With the built-in spawn tool, the child uses the host's configured default child route when present and otherwise inherits the parent's route. |
| The `pstack-models.mdc` rule, `~/.cursor/rules/pstack-models.mdc` | Use `$DSH_HOME/pstack/models.json` for saved role choices. The caller reads this JSON before delegation when it exists and omits the route arguments for an unconfigured role. |
| A role value `<model> <effort>`, such as `opus high` | When the tool supports model selection, pass the route as separate `provider`, `model`, and optional `reasoning_effort` arguments. |

## setup-pstack

`$DSH_HOME` defaults to `~/.dsh`.

1. Discover available routes with `list_subagent_models`, or ask the user for routes when discovery is unavailable. Confirm the role and budget choices using available routes and advertised efforts.
2. If the existing role file has a format you recognize, save the confirmed changes in that format and preserve untouched choices. Read the JSON back and verify the changes before reporting success.
3. If the file is missing or its format is unknown, show the confirmed choices and report them as unsaved.

## Paths

| Cursor | DeepSeek Harness |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | Project skills live in `.dsh/skills/` or `.agents/skills/`; user skills live in `$DSH_HOME/skills/` or `$DSH_AGENTS_HOME/skills/`. |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | A profile is `$DSH_HOME/profiles/<name>/`, holding `cordis.patch.yml`; a plugin manifest is the `dsh` section of its `package.json`. |
| `.cursor/rules/*.mdc`, always-applied rules | General rules use the `AGENTS.md` chain; DeepSeek Harness never reads `.mdc`. Project `AGENTS.md`/`AGENTS.local.md` (`CLAUDE.md` accepted), `$DSH_HOME/AGENTS.md`, and `$DSH_AGENTS_HOME/AGENTS.md`. |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when the package ships it. Read the local copy and give the user the public URL when needed. Resolve relative paths in a skill from the directory containing that skill's `SKILL.md`. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `$DSH_HOME/sessions/<project-key>/<session-id>/`, one log per session. Optional session search adds model-facing search tools. |

## Cursor-only features

For a skipped step, write `Skipped in DeepSeek Harness: <step>. <reason>.` and continue without asking or retrying. If a later step needs the missing output, leave a placeholder and name it in that notice. A skipped step is not a passed step.

| Cursor | DeepSeek Harness |
| --- | --- |
| Cursor Automations: routines, `update_state` routine calls, `api2.cursor.sh/automations` webhooks, routine wakes, and `SendToUser` secret requests | Skip with the line. |
| Bugbot | Treat PR comments as ordinary review threads and use the step's `gh` command; skip starting or waiting for Bugbot when there is no check or comment. |
| Cursor cloud agents | Map `environment: "cloud"` to a local worktree; skip steps that need the cloud machine itself. |
| A built-in PR tool | Use the step's `gh` command through `bash`; that is not a skip, so write no line. |
