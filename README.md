<div align="center">
  <img src="./assets/logo.png" width="144" alt="dsh-pstack logo" />

  <h1>dsh-pstack</h1>

  <p>
    <strong>Bring pstack's rigorous agent workflows to DeepSeek Harness</strong>
  </p>

  <p>English · <a href="./README.zh.md">中文</a></p>

  <p>
    <a href="https://npmx.dev/package/dsh-pstack"><img src="https://img.shields.io/npm/v/dsh-pstack?style=flat-square&colorA=080f12&colorB=1fa669" alt="npm version" /></a>
    <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/dsh-%3E%3D0.4.0--alpha.1-1f6feb?style=flat-square" alt="dsh >=0.4.0-alpha.1" /></a>
    <a href="https://github.com/cursor/plugins/tree/main/pstack"><img src="https://img.shields.io/badge/pstack-0.15.51-d97706?style=flat-square" alt="pstack 0.15.51" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/github/license/l246804/dsh-pstack?style=flat-square&colorA=080f12&colorB=1fa669" alt="license" /></a>
    <a href="https://dshopen.org/plugins/dsh-pstack/"><img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fdshopen.org%2Fbadge%2Fdsh-pstack.json%3Flang%3Den&style=flat-square" alt="Open Plugin Market" /></a>
    <a href="https://awesome-dsh-plugin.com"><img src="https://awesome-dsh-plugin.com/badge.svg" alt="Awesome DSH Plugin" /></a>
  </p>

  <table>
    <tr>
      <td align="center"><strong>60</strong><br /><sub>pstack skills</sub></td>
      <td align="center"><strong>22</strong><br /><sub>playbooks</sub></td>
      <td align="center"><strong>4</strong><br /><sub>plugin tools</sub></td>
      <td align="center"><strong>3</strong><br /><sub>subagent presets</sub></td>
    </tr>
  </table>

  <p>
    <a href="#quick-start">🚀 Quick start</a> ·
    <a href="#commands">⌨️ Commands</a> ·
    <a href="#configuration">🎛️ Configuration</a> ·
    <a href="#capabilities">🧩 Capabilities</a> ·
    <a href="#limitations">⚠️ Limitations</a> ·
    <a href="#compatibility">📦 Compatibility</a>
  </p>
</div>

---

`dsh-pstack` brings [pstack](https://github.com/cursor/plugins/tree/main/pstack)'s planning, implementation, review, and verification workflows to [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH), including the upstream skills, playbooks, and reference documents.

- **Start from a task.** Use `/poteto-mode` for the full workflow, or a skill for one job.
- **Choose models by role.** Set each role's provider, model, and reasoning effort, or inherit the parent Session's model.
- **Coordinate subagents.** Delegate implementation, read-only research, and review; optionally use Agent Teams to track shared work.

Real-session results are in [Port verification](#-port-verification); the Cursor-to-DSH mapping is in [the runtime mapping](./src/dsh.md).

<a id="quick-start"></a>

## 🚀 Quick start

> [!IMPORTANT]
> Requires DSH `>=0.4.0-alpha.1` and Node.js `>=24.22.3`. Each release's DSH range is in [Compatibility](#compatibility).

1. **Install the plugin.**

   ```sh
   dsh plugin --profile web add dsh-pstack
   ```

   You can also install it from the **Plugins** page in Web or Desktop.

2. **Open a new Session.** Restart DSH first if the installation reports that a restart is required.

3. **Start a task.** Invoke `/poteto-mode` and describe what you want to build or fix. Use `/poteto-help` to explore the workflows.

<a id="commands"></a>

## ⌨️ Common commands

Use **PStack skills** to find and invoke manual skills.

<details>
<summary>View the PStack skills picker</summary>

![PStack skills picker](./assets/manual-skills-picker.png)

</details>

| Task | Commands |
|---|---|
| Help | `/poteto-help` |
| Configure role models | `/setup-pstack` |
| Shape the request | `/reframe`, `/sharpen` |
| Plan and build | `/poteto-mode`, `/architect`, `/arena`, `/swarm` |
| Understand and investigate | `/how`, `/why`, `/teach` |
| Verify | `/create-verification-skill`, `/statechart` |
| Review and maintain | `/show-me-your-work`, `/reflect`, `/correct`, `/no-prose`, `/no-comments` |

<a id="configuration"></a>

## 🎛️ Configuration

Open **Plugins → Installed plugins → pstack → Settings**. The configuration is shown inline in this tab.

<details>
<summary>View the Settings tab and General settings</summary>

![General settings in the Settings tab](./assets/plugin-general.png)

</details>

### Workflow switches

| Switch | Effect |
|---|---|
| **Poteto workflow** | Keeps the `poteto-mode` rules in the system prompt on every turn and routes individual delegation and model discovery through pstack's tools. Available under any preset except the built-in Minimal and Chat presets. |
| **Agent Teams** | Makes `pstack_subagent` start teammates that can track shared work on the Team board. |

The switches are independent and can be enabled together. Change them for the **current Session** in the model and reasoning menu. Set defaults for **new Sessions** in the plugin's **Settings → General** tab.

The **General** tab also offers **Restrict explicit pstack subagent models**, which defaults to off. When enabled for a new session, `pstack_subagent` accepts explicit `provider` and `model` pairs from the current **Role models** configuration. Omit both fields to inherit the parent's model. Existing sessions keep their saved switch value.

When Poteto is enabled, checkpoints remind the model to follow the workflow at the start of a user turn. The first reminder fires when the last reported context usage or the number of user turns reaches its configured threshold. Later reminders follow the configured turn interval. Successful compaction starts a new cycle, and reopening the session resumes its saved progress. View or change the defaults for new sessions on the **General** tab.

<details>
<summary>View workflow switches and keyboard shortcut setup</summary>

**Current Session**

![Session workflow switches](./assets/session-workflow-switches.png)

**Keyboard shortcut**

Assign **Toggle Poteto workflow** in **Settings → General → Shortcuts** to toggle the current Session's Poteto switch.

![Toggle Poteto workflow shortcut](./assets/shortcut-toggle-poteto.png)

</details>

### Role models

In **Role models**, choose a provider, model, and reasoning effort for each role, then save the changed row or use **Save all**. **Adjust budget** previews and applies reasoning levels across roles.

`/setup-pstack` in a Session also discovers available models and configures roles. Both paths save to `$DSH_HOME/pstack/models.json`; an unconfigured role uses the parent Session's model and reasoning effort.

<details>
<summary>View role model settings</summary>

![Role models](./assets/plugin-roles.png)

</details>

<a id="capabilities"></a>

## 🧩 Capabilities

### 🛠️ Plugin tools

The agent uses these tools during workflows; you can start with the [commands above](#commands).

| Tool | Function |
|---|---|
| `pstack_subagent` | Starts a subagent with the selected preset, model, and reasoning effort. |
| `pstack_interrupt` | Stops a pstack subagent's current turn. |
| `pstack_models` | Lists the providers, models, and reasoning efforts this deployment serves. |
| `pstack_roles` | Reports each role's configured routes, served reasoning efforts, and defaults. |

### 🎭 Agent presets

The package ships three child presets for delegation. The parent Session's preset does not need to change to invoke pstack skills.

| Preset | Use |
|---|---|
| `poteto-agent` | Implementation delegation with the pstack persona and `poteto-mode` instructions. |
| `comment-sicko` | Read-only comment review; reports deletion targets and `MUST KILL` symbols. |
| `readonly` | Sandbox-enforced read-only researcher for inspection and evidence gathering. |

### 📚 Additional skills

These skills add authoring, project-maintenance, and evidence-gathering workflows.

| Skill | Use it to |
|---|---|
| `writing-for-agents` | Write or review skills and agent instructions such as `AGENTS.md` and `CLAUDE.md`. |
| `deslop` | Remove unnecessary comments, defensive code, casts, and nesting from a diff without changing behavior. |
| `control-ui` | Drive a local Web, IDE, or Electron interface and capture visual or accessibility evidence. |
| `control-cli` | Drive an interactive CLI or TUI and capture terminal transcripts or performance evidence. |
| `domain-modeling` | Clarify domain terms, update the glossary, and record the reasoning behind architectural decisions. |
| `setup-project-docs` | Set up the architecture guide and instructions for finding the project's glossary and decisions, and copy the bundled `domain-modeling` skill into the project. |
| `docs-drift` | Audit maintained documentation and repair approved drift, redundancy, and unsupported claims. |

## 🔌 Optional DSH plugins

Enable these capabilities as needed in **Plugins → Installed plugins → pstack → Settings → Recommended plugins**. **Enable all** applies only to the **Recommended** group: worktrees/PRs and Session history.

<details>
<summary>View recommended plugin settings</summary>

![Recommended plugins](./assets/plugin-recommended.png)

</details>

| Use case | Plugin | Capability |
|---|---|---|
| Worktrees and GitHub PRs | `@deepseek-ai/dsh-experimental-forge-bundle` | Worktree tools and a panel for pull requests, checks, and diffs. GitHub status requires a logged-in `gh`. |
| Session history | `@deepseek-ai/dsh-experimental-session-search` | Search and read past sessions, including subagents, whose working directory exactly matches the current Session. |
| Persistent terminals | `@deepseek-ai/dsh-experimental-terminal-bundle` | Persistent shell and REPL sessions for CLI and TUI verification. |

These bundles ship with DSH and can also be enabled on the **Plugins** page; follow any restart prompt. See each plugin's help for runtime requirements and the [adaptation guide](./src/dsh.md) for unavailable capabilities.

## 🧪 Port verification

The [validation results](./playground/results/README.md) use `dsh-web-profile-playground@0.2.0` to prepare isolated DSH Web workers for each target and scenario. The original `native/base`, `native/render`, `adapted/base`, and `adapted/render` combinations map to `native`, `native-render`, `adapted`, and `adapted-render`; render targets install `@changfenhuang/dsh-genui@0.23.1`. Each scenario records its latest test date, conclusion, and screenshots; use the [run guide](./playground/docs/run.md) with `playground:prepare` or the manual `playground:open/reset/close` and `playground:ui:open/reset/close` tasks to reproduce it. A new release does not imply every scenario was rerun.

<a id="limitations"></a>

## ⚠️ Adaptation boundaries

The main differences from running pstack in Cursor:

| Area | Behavior in DSH |
|---|---|
| Cursor cloud services | Cursor Automations, webhooks, `SendToUser`, cloud agents, and persistent Projects are unavailable. Worktrees and local scheduling cover local tasks; steps that need Cursor's cloud services are skipped. |
| Bugbot | Cannot start, configure, or wait for Bugbot. Existing Bugbot comments remain ordinary PR review threads. |
| PR workflows | The agent uses `gh` and Git commands. The optional forge plugin adds worktree tools and a PR panel. |
| Diagrams and media | Standard DSH displays images and SVG inline; Mermaid stays text, and audio/video appears as file cards. Use project tools or external renderers for files. See the [video playback results](./playground/results/inline-video-playback/result.md). |

## ❓ FAQ

<details>
<summary><strong>Preset names show in English</strong></summary>

Set the language to Chinese in **Settings → General → Language**, then restart DSH. The row may already show Chinese because it follows the browser; select Chinese again to save the preference preset names use at host start.

</details>

<details>
<summary><strong>The model sometimes picks the wrong tool or path</strong></summary>

Retry the step. If it repeats, file a model behavior report with the command or prompt, retry results, and frequency. The adapter reduces these mistakes but cannot make the model always follow it.

</details>

<details>
<summary><strong>An older Session fails to load after upgrading</strong></summary>

If the error mentions a `poteto/mode` event, open **Plugins → Installed plugins → pstack → Settings → Repair → Scan and repair**, scan Sessions, select the affected ones, confirm the repair queue, and restart DSH.

![Repair tab](./assets/plugin-repair.png)

</details>

<details>
<summary><strong>An online update fails, or presets do not activate after updating</strong></summary>

When you update a plugin online in DSH, and the new version changes where dependencies are installed, hot reload can keep using the old path. Preset activation then fails and DSH restores the previous version without data loss.

When an update asks for a restart, quit DSH completely, including the system tray, and open it again. If DSH already restored the previous version, run the update again, or run `dsh plugin --profile <name> add dsh-pstack` manually, then quit DSH completely and open it again. End sessions that use a pstack preset before updating to avoid an update that stops at the restart step.

</details>

<details>
<summary><strong>The plugin marketplace reports a host compatibility risk</strong></summary>

dsh-pstack pins the peer versions of its DSH packages to the DSH baseline it was built against. Some marketplace tools compare each peer version with the running DSH version and report a host compatibility risk. DSH checks compatibility with the DSH version range the plugin declares, so the warning does not block installation or use. See [Compatibility](#compatibility) for the supported DSH ranges.

</details>

## 📦 Compatibility

<a id="compatibility"></a>

Releases are grouped by supported DSH range. Each table lists the dsh-pstack releases and the pstack version each bundles.

**DSH `>=0.4.0-alpha.1`**

| dsh-pstack release | pstack version |
|---|---|
| `0.8.0` | `0.15.51` |
| `0.7.0` | `0.15.51` |
| `0.7.0-rc.1` | `0.15.51` |

**DSH `>=0.3.0-alpha.1`**

| dsh-pstack release | pstack version |
|---|---|
| `0.6.1` | `0.15.51` |
| `0.6.0` | `0.15.51` |

**DSH `>=0.2.3-alpha.3`**

| dsh-pstack release | pstack version |
|---|---|
| `0.6.0-rc.3` | `0.15.51` |
| `0.6.0-rc.2` | `0.15.49` |

Older DSH baselines move to [compatibility history](./docs/compatibility-history.md).

After an upgrade, the plugin also shows the new release notes in a dialog once. Read release notes for any version on [GitHub Releases](https://github.com/l246804/dsh-pstack/releases), or reopen them in the plugin under **Plugins → Installed plugins → pstack → Settings → Release notes**.

<details>
<summary>View the release notes screenshots</summary>

**Upgrade dialog**

![Release notes dialog after an upgrade](./assets/release-notes-dialog.png)

**Release notes tab in Settings**

![Release notes tab in Settings](./assets/plugin-release-notes.png)

</details>

## 🔗 Friendly links

- [LinuxDo - 新的理想型社区](https://linux.do/)

## 🤝 Contributing

Setup, the pull request check, commit and localization rules, and the merge requirement are in [CONTRIBUTING.md](./CONTRIBUTING.md). Bug reports are most useful with the DSH version, the dsh-pstack version, and the command or session that failed.

## 💛 Credits

- [pstack](https://github.com/cursor/plugins/tree/main/pstack), designed and open-sourced by Lauren Tan and the Cursor team; the foundation of this port.
- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), developed by the DeepSeek team and the host platform for this plugin.
- [cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit), the source of the vendored `deslop`, `control-ui`, and `control-cli` skills.
- [mattpocock/skills](https://github.com/mattpocock/skills), the source of the vendored `writing-for-agents` and `domain-modeling` skills.

Source revisions for bundled third-party skills are in [`skills/skills-lock.json`](./skills/skills-lock.json). This project is a community port, not an official Cursor or DeepSeek release.

## ☕ Sponsorship

If this project saves you time, you can buy me a coffee.

<details>
<summary>Payment codes</summary>

| WeChat | Alipay |
| :---: | :---: |
| <a href="./assets/sponsor-wechat.png"><img src="./assets/sponsor-wechat.png" width="150" alt="WeChat reward code" /></a> | <a href="./assets/sponsor-alipay.png"><img src="./assets/sponsor-alipay.png" width="150" alt="Alipay payment code" /></a> |

</details>

## 📄 License

Original dsh-pstack code and documentation use the [MIT license](./LICENSE) © [leiwang](https://github.com/l246804). Bundled pstack and third-party skills retain their upstream licenses. Copyright notices for the third-party skills are in [NOTICE](./NOTICE).
