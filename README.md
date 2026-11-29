<div align="center">
  <img src="./assets/logo.png" width="144" alt="dsh-pstack logo" />

  <h1>dsh-pstack</h1>

  <p>
    <strong>Bring pstack's rigorous agent workflows to DeepSeek Harness</strong>
  </p>

  <p>English · <a href="./README.zh.md">中文</a></p>

  <p>
    <a href="https://npmx.dev/package/dsh-pstack"><img src="https://img.shields.io/npm/v/dsh-pstack?style=flat-square&colorA=080f12&colorB=1fa669" alt="npm version" /></a>
    <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/dsh-%3E%3D0.2.3--alpha.3-1f6feb?style=flat-square" alt="dsh >=0.2.3-alpha.3" /></a>
    <a href="https://github.com/cursor/plugins/tree/main/pstack"><img src="https://img.shields.io/badge/pstack-0.15.48-d97706?style=flat-square" alt="pstack 0.15.48" /></a>
    <a href="https://github.com/l246804/dsh-pstack/blob/main/LICENSE"><img src="https://img.shields.io/github/license/l246804/dsh-pstack?style=flat-square&colorA=080f12&colorB=1fa669" alt="license" /></a>
    <a href="https://dshopen.org/plugins/dsh-pstack/"><img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fdshopen.org%2Fbadge%2Fdsh-pstack.json%3Flang%3Den&style=flat-square" alt="Open Plugin Market" /></a>
    <a href="https://awesome-dsh-plugin.com"><img src="https://awesome-dsh-plugin.com/badge.svg" alt="Awesome DSH Plugin" /></a>
  </p>

  <table>
    <tr>
      <td align="center"><strong>59</strong><br /><sub>pstack skills</sub></td>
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

`dsh-pstack` brings [pstack](https://github.com/cursor/plugins/tree/main/pstack)'s planning, implementation, review, and verification workflows to [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH), with the upstream skills, playbooks, and reference documents included.

- **Start from a task.** Use `/poteto-mode` for the full workflow, or choose a skill for a specific job.
- **Choose models by role.** Set each role's provider, model, and reasoning effort, or use the parent Session's model.
- **Coordinate subagents.** Delegate implementation, read-only research, and review; optionally use Agent Teams to track shared work.

See [Port verification](#-port-verification) for results from real DSH Web sessions and the [runtime mapping](./src/dsh.md) for how Cursor capabilities map to DSH.

<a id="quick-start"></a>

## 🚀 Quick start

> [!IMPORTANT]
> Requires DSH `>=0.2.3-alpha.3` and Node.js `>=24.22.3`. See [Compatibility](#compatibility) for each release's supported DSH range.

1. **Install the plugin.**

   ```sh
   dsh plugin --profile web add dsh-pstack
   ```

   You can also install it from the **Plugins** page in Web or Desktop.

2. **Open a new Session.** Restart DSH first if the installation reports that a restart is required.

3. **Start a task.** Invoke `/poteto-mode` and describe what you want to build or fix. Use `/poteto-help` to explore the workflows.

You can start with the parent Session's model. To choose models by role or keep the workflow active on every turn, see [Configuration](#configuration).

<a id="commands"></a>

## ⌨️ Common commands

| Task | Commands |
|---|---|
| Help | `/poteto-help` |
| Configure role models | `/setup-pstack` |
| Shape the request | `/reframe`, `/sharpen` |
| Plan and build | `/poteto-mode`, `/architect`, `/arena`, `/swarm` |
| Understand and investigate | `/how`, `/why`, `/teach` |
| Verify | `/create-verification-skill`, `/statechart` |
| Review and maintain | `/show-me-your-work`, `/retro`, `/docs-drift` |

<a id="configuration"></a>

## 🎛️ Configuration

Open **Plugins → Installed plugins → pstack → Configure**.

<details>
<summary>View the configuration entry</summary>

![Configure entry](./assets/plugin-configure.png)

</details>

### Workflow switches

| Switch | Effect |
|---|---|
| **Poteto workflow** | Keeps the `poteto-mode` rules in the system prompt on every turn. Available under any preset except the built-in Minimal preset. |
| **Use Agent Teams** | Makes `pstack_subagent` start teammates that can track shared work on the Team board. |

The switches are independent and can be enabled together. Change them for the **current Session** in the model and reasoning menu. Set defaults for **new Sessions** on the configuration dialog's **General** tab.

<details>
<summary>View workflow switches and keyboard shortcut setup</summary>

**Current Session**

![Session workflow switches](./assets/session-workflow-switches.png)

**Defaults for new Sessions**

Use **Default for new sessions** and **Default Agent Teams for new sessions** on the **General** tab.

![General settings](./assets/plugin-general.png)

**Keyboard shortcut**

Assign **Toggle Poteto workflow** in **Settings → General → Shortcuts** to toggle the current Session's Poteto switch from the keyboard.

![Toggle Poteto workflow shortcut](./assets/shortcut-toggle-poteto.png)

</details>

### Role models

In **Role models**, choose a provider, model, and reasoning effort for each role, then save the changed row or use **Save all**. **Adjust budget** lets you preview and apply reasoning levels across roles.

You can also run `/setup-pstack` in a Session to discover available models and configure roles. Both paths save to `$DSH_HOME/pstack/models.json`; an unconfigured role uses the parent Session's model and reasoning effort.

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
| `pstack_roles` | Reports each role's configured routes, with the available reasoning efforts and defaults for each route. |

### 🎭 Agent presets

The package ships three child presets for delegation. You do not need to switch the parent Session's preset to invoke pstack skills.

| Preset | Use |
|---|---|
| `poteto-agent` | Handles implementation delegation with the pstack persona and `poteto-mode` instructions. |
| `comment-sicko` | Handles read-only comment review and reports deletion targets and `MUST KILL` symbols. |
| `readonly` | Provides a sandbox-enforced read-only researcher for inspection and evidence gathering. |

### 📚 Additional skills

These skills extend pstack with authoring, project-maintenance, and evidence-gathering workflows.

| Skill | Use it to |
|---|---|
| `writing-for-agents` | Write or review skills and agent instructions such as `AGENTS.md` and `CLAUDE.md`. |
| `retro` | Review a coding session's environment for improvements to navigation, checks, conventions, tools, and information access. |
| `deslop` | Clean unnecessary comments, defensive code, casts, and nesting from a diff without changing behavior. |
| `control-ui` | Drive a local Web, IDE, or Electron interface and capture visual or accessibility evidence. |
| `control-cli` | Drive an interactive CLI or TUI and capture terminal transcripts or performance evidence. |
| `decision-write` | Record a design choice, its rationale, and its implementation evidence through a traceable lifecycle. |
| `decision-audit` | Check decision-record status, scope, implementation anchors, and supersession as design history grows. |
| `setup-project-docs` | Establish architecture, glossary, decision conventions, and pointers for a project's documentation. |
| `docs-drift` | Audit maintained documentation and repair approved drift, redundancy, and unsupported claims. |

## 🔌 Optional DSH plugins

Enable these capabilities as needed in **Configure → Recommended plugins**. **Enable all** applies only to the **Recommended** group: worktrees/PRs and Session history.

<details>
<summary>View recommended plugin settings</summary>

![Recommended plugins](./assets/plugin-recommended.png)

</details>

| Use case | Plugin | Capability |
|---|---|---|
| Worktrees and GitHub PRs | `@deepseek-ai/dsh-experimental-forge-bundle` | Worktree tools and a panel for pull requests, checks, and diffs. GitHub status requires a logged-in `gh`. |
| Session history | `@deepseek-ai/dsh-experimental-session-search` | Search and read past sessions, including subagents, whose working directory exactly matches the current Session. |
| Desktop verification | `@deepseek-ai/dsh-cua-bundle` | Desktop control in macOS and native Windows PTC sessions; available actions depend on the platform. |
| Persistent terminals | `@deepseek-ai/dsh-experimental-terminal-bundle` | Persistent shell and REPL sessions for CLI and TUI verification. |
| Autonomous loops | `@deepseek-ai/dsh-experimental-ralph-bundle` | Runs a foreground loop, starting a fresh subagent each round. |

These optional bundles ship with DSH. You can also enable them through **Plugins → Add plugin**; follow any restart prompt. See each plugin's help for runtime requirements and the [DSH adaptation guide](./src/dsh.md) for unavailable capabilities.

## 🧪 Port verification

The [validation results](./playground/results/README.md) compare native DSH with the adapted plugin using real Web sessions. Each scenario records its latest test date, conclusion, and screenshots; a new release does not imply every scenario was rerun. See the [run guide](./playground/docs/run.md) to reproduce a scenario.

<a id="limitations"></a>

## ⚠️ Adaptation boundaries

The main differences from running pstack in Cursor are listed below.

| Area | Behavior in DSH |
|---|---|
| Cursor cloud services | Cursor Automations, webhooks, `SendToUser`, cloud agents, and persistent Projects are unavailable. Worktrees and local scheduling cover local tasks; steps requiring Cursor's cloud services are skipped. |
| Bugbot | Cannot start, configure, or wait for Bugbot. You can still handle existing Bugbot comments as PR reviews. |
| PR workflows | The agent uses `gh` and Git commands. The optional forge plugin provides worktree tools and a PR panel. |
| Diagrams and media | Standard DSH displays images and SVG inline; Mermaid remains text, and audio/video appears as file cards. Use project tools or external renderers to produce files. See the [video playback results](./playground/results/inline-video-playback/result.md). |

## ❓ FAQ

<details>
<summary><strong>Preset names show in English</strong></summary>

Set the language to Chinese in **Settings → General → Language**, then restart DSH. The row may already show Chinese because it follows the browser. Select Chinese again. That saves the preference that preset names use when the host starts.

</details>

<details>
<summary><strong>The model sometimes picks the wrong tool or path</strong></summary>

Retry the step. If the behavior repeats, file a model behavior report with the command or prompt, retry results, and frequency. The adapter can reduce these mistakes but cannot guarantee that the model always follows it.

</details>

<details>
<summary><strong>An older Session fails to load after upgrading</strong></summary>

If the error mentions a `poteto/mode` event, open **Configure → Repair → Scan and repair**. Scan Sessions, select the affected ones, and confirm the repair queue. Restart DSH to apply the repair.

![Repair tab](./assets/plugin-repair.png)

</details>

## 📦 Compatibility

<a id="compatibility"></a>

Releases are grouped by their supported DSH range. Each table lists the dsh-pstack releases and the pstack version each bundles.

**DSH `>=0.2.3-alpha.2`**

| dsh-pstack release | pstack version |
|---|---|
| `0.6.0-rc.1` | `0.15.48` |

**DSH `>=0.2.2-rc.2`**

| dsh-pstack release | pstack version |
|---|---|
| `0.5.2` | `0.15.43` |

**DSH `>=0.2.2-rc.1`**

| dsh-pstack release | pstack version |
|---|---|
| `0.4.1` | `0.15.36` |
| `0.3.1` | `0.15.36` |

Older DSH baselines move to [compatibility history](./docs/compatibility-history.md).

## 🔗 Friendly links

- [LinuxDo - 新的理想型社区](https://linux.do/)

## 🤝 Contributing

Setup, the pull request check, commit and localization rules, and the merge requirement are in [CONTRIBUTING.md](./CONTRIBUTING.md). Bug reports are most useful with the DSH version, the dsh-pstack version, and the command or session that failed.

## 💛 Credits

- [pstack](https://github.com/cursor/plugins/tree/main/pstack), designed and open-sourced by Lauren Tan and the Cursor team. It is the foundation of this port.
- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), developed by the DeepSeek team. It is the host platform for this plugin.
- [cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit), the source of the vendored `deslop`, `control-ui`, and `control-cli` skills.
- [mattpocock/skills](https://github.com/mattpocock/skills), the source of the vendored `writing-for-agents` and `retro` skills.

Source revisions for bundled third-party skills are recorded in [`skills/skills-lock.json`](./skills/skills-lock.json). This project is a community port, not an official Cursor or DeepSeek release.

## ☕ Sponsorship

If this project saves you time, you can buy me a coffee.

<details>
<summary>Payment codes</summary>

| WeChat | Alipay |
| :---: | :---: |
| <a href="./assets/sponsor-wechat.png"><img src="./assets/sponsor-wechat.png" width="150" alt="WeChat reward code" /></a> | <a href="./assets/sponsor-alipay.png"><img src="./assets/sponsor-alipay.png" width="150" alt="Alipay payment code" /></a> |

</details>

## 📄 License

Original dsh-pstack code and documentation use the [MIT license](./LICENSE) © [leiwang](https://github.com/l246804). Bundled upstream projects and vendored skills use their upstream licenses. See [Credits](#-credits).
