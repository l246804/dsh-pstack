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
| `Task` | `pstack_subagent` replaces `Task`; call it once per child in one message. Use its tool schema for arguments and §Models for route selection. |
| `AskQuestion` | `ask_user_question` accepts a batch of questions with options and free input. Only a live root agent has a human answerer; a delegated child keeps questions in its result. Use plain text when the tool is absent. |
| Open a todolist | `todo_write` replaces the whole list and has no `skipped` status. Keep a skipped step visible in `content` as `skip: <reason> - <step>` and mark it `completed`. |
| Run another pstack skill (`/name` or "the **name** skill") | Use native `skill` for catalog skills; a user `/name` gesture injects the skill directly. For an upstream pstack skill hidden by `disable-model-invocation: true`, read `<pstack>/skills/<name>/SKILL.md`. Built-in help is `poteto-help`. |
| `Grep`, `Glob` | `grep` and `glob` are native; use `bash` with `rg` only when neither exists. |

## Subagent fields

| Cursor | DeepSeek Harness |
| --- | --- |
| `subagent_type: generalPurpose` | `agent_preset: "general"` (the default) joins the parent preset and inherits its tools. |
| `poteto-agent`, `comment-sicko` | `agent_preset: "poteto-agent"` or `agent_preset: "comment-sicko"`. These are agent presets, not `subagent_type` values. |
| `readonly: true` | `agent_preset: "readonly"` gives the child a read-only sandbox. Use `general` when the child must write. |
| `readonly: false` | `agent_preset: "general"`. |
| `environment: "cloud"` | No cloud agents. Use `enter_worktree` when available to work in a local worktree; otherwise skip with the line. |
| `environment: "local"` | No such argument; a child starts in the session directory. |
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
| `claude-<family>-<version>-<effort>[-fast]` | Drop `-fast`; DeepSeek Harness has no speed parameter. Read the role's `provider`, `model`, and `reasoning_effort` from `pstack_roles`, and use a served `effort` when you change it. |
| A `grok-*`, `gpt-*`, or other non-Claude slug | Pick the closest advertised route, or omit the route and let the child inherit the parent route; say which you did. |
| `auto` or `inherit-parent` | Omit the route; the child inherits the parent route. |
| The pstack role file | `$DSH_HOME/pstack/models.json`. Read it through `pstack_roles`; `pstack_subagent` does not parse it. A missing file leaves the parent route in effect. |
| A role value such as `<model> <effort>` | Use the structured route object described under setup-pstack; never join or split a `provider/model` string. |

When the child route changes, omitting `reasoning_effort` uses the target model's default. Keeping the parent route also keeps its effort unless explicitly overridden.

## setup-pstack

1. Discover available routes with `pstack_models`. If none can be detected, ask the user for their available routes. Query `pstack_roles` for the role names and which accept a single route or an ordered list.
2. Resolve the role file at `$DSH_HOME/pstack/models.json`. Use the DSH environment's home, which defaults to `~/.dsh` when `DSH_HOME` is unset or blank. Read the existing JSON if present and use its routes and budget as the current choices. A missing role inherits the parent route.
3. Show the proposed roles and budget and ask the user to confirm. Preserve choices they leave alone. When changing the budget, use `large` (`xhigh`), `medium` (`high`), or `small` (`medium`) as the target and choose the closest advertised effort at or below it. When a route is unavailable, show that and ask the user to choose another route or inherit. Each configured panel entry is a candidate, except the arena cross-judge pool, which is an ordered list for one judge.
4. Save the complete confirmed document to `$DSH_HOME/pstack/models.json`. The directory is created if needed. Use `version: 2`, an optional `budget` string, and a `roles` object with arrays of structured entries. The example uses placeholder route IDs and shows both route kinds.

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

5. Query `pstack_roles` again. Compare each changed role's returned routes, in order, with the confirmed choices. Compare `effort` in the file to `reasoning_effort` in the result and check inherit entries by their `inherit` flag. Report success when write and readback agree. If writing or readback fails, report the failure and offer **Role models** in the plugin configuration.

## Paths

| Cursor | DeepSeek Harness |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | Project skills live in `.dsh/skills/` or `.agents/skills/`; user skills live in `$DSH_HOME/skills/` or `$DSH_AGENTS_HOME/skills/`. Packaged pstack skills live under `<pstack>/skills/` and load by reading their `SKILL.md`. |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | Resolve package resources beside their `SKILL.md`; a plugin manifest is the `dsh` section of its `package.json`. |
| `.cursor/rules/*.mdc`, always-applied rules | The `AGENTS.md`-compatible chain. DeepSeek Harness never reads `.mdc`. |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when the package ships it. Read the local copy and give the user the public URL when needed. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `$DSH_HOME/sessions/<workspace-key>/<session-id>/`. Optional session search adds model-facing search tools. |

## Local replacements

| Cursor | DeepSeek Harness |
| --- | --- |
| `create-skill` | Use the vendored `writing-for-agents` skill to create or review a skill, then write and validate its `SKILL.md` directly. |
| `/deslop` | Use the vendored `deslop` skill for code slop; `unslop` is only for prose. |
| `/loop` | Use `create_goal` for automatic continuation, `schedule_create` for a timed heartbeat, or a background `bash` watcher for observable events. |
| `/automate` | Use `writing-for-agents` to turn verified work patterns into a personal skill; fall back to available session evidence when history search is unavailable. |
| `control-ui`, `control-cli`, `cursor-team-kit` | Use the vendored instruction skills; their browser or PTY requirements are stated in their own `SKILL.md`. |

## Cursor-only features

For a skipped step, write `Skipped in DeepSeek Harness: <step>. <reason>.` and continue without asking or retrying. If a later step needs the missing output, leave a placeholder and name it in that notice. A skipped step is not a passed step.

| Cursor | DeepSeek Harness |
| --- | --- |
| Cursor Automations, routines, webhooks, and `SendToUser` secrets | Skip with the line. Use local scheduling or background work where it fits the step. |
| Bugbot | Treat PR comments as ordinary review threads and use the step's `gh` command; skip starting or waiting for Bugbot when there is no check or comment. |
| Cursor cloud agents | Map `environment: "cloud"` to a local worktree; skip steps that need the cloud machine itself. |
| A built-in PR tool | Use the step's `gh` command through `bash`; that is not a skip, so write no line. |
| Cursor Projects | Skip with the line; there is no persistent cloud Project coordinator. |
