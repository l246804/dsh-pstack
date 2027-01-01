<div align="center">
  <img src="./assets/logo.png" width="144" alt="dsh-pstack logo" />

  <h1>dsh-pstack</h1>

  <p>
    <strong>把 pstack 的严格代理工作流带进 DeepSeek Harness</strong>
  </p>

  <p><a href="./README.md">English</a> · 中文</p>

  <p>
    <a href="https://npmx.dev/package/dsh-pstack"><img src="https://img.shields.io/npm/v/dsh-pstack?style=flat-square&colorA=080f12&colorB=1fa669" alt="npm version" /></a>
    <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/dsh-%3E%3D0.4.0--alpha.1-1f6feb?style=flat-square" alt="dsh >=0.4.0-alpha.1" /></a>
    <a href="https://github.com/cursor/plugins/tree/main/pstack"><img src="https://img.shields.io/badge/pstack-0.15.51-d97706?style=flat-square" alt="pstack 0.15.51" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/github/license/l246804/dsh-pstack?style=flat-square&colorA=080f12&colorB=1fa669" alt="license" /></a>
    <a href="https://dshopen.org/plugins/dsh-pstack/"><img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fdshopen.org%2Fbadge%2Fdsh-pstack.json%3Flang%3Dzh&style=flat-square" alt="开放插件市场" /></a>
    <a href="https://awesome-dsh-plugin.com"><img src="https://awesome-dsh-plugin.com/badge.svg" alt="Awesome DSH Plugin" /></a>
  </p>

  <table>
    <tr>
      <td align="center"><strong>60</strong><br /><sub>pstack 技能</sub></td>
      <td align="center"><strong>22</strong><br /><sub>playbook</sub></td>
      <td align="center"><strong>4</strong><br /><sub>插件工具</sub></td>
      <td align="center"><strong>3</strong><br /><sub>子代理预设</sub></td>
    </tr>
  </table>

  <p>
    <a href="#quick-start">🚀 快速开始</a> ·
    <a href="#commands">⌨️ 常用命令</a> ·
    <a href="#configuration">🎛️ 配置</a> ·
    <a href="#capabilities">🧩 能力</a> ·
    <a href="#limitations">⚠️ 能力限制</a> ·
    <a href="#compatibility">📦 兼容性</a>
  </p>
</div>

---

`dsh-pstack` 将 [pstack](https://github.com/cursor/plugins/tree/main/pstack) 的规划、实现、审查与验证工作流带到 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH），随包提供上游技能、playbook 与参考文档。

- **从任务开始。** 用 `/poteto-mode` 启动完整工作流，或选择技能处理具体任务。
- **按角色选择模型。** 为角色设置提供方、模型和推理强度，也可以沿用父会话的模型。
- **协调子代理。** 委派实现、只读研究与审查任务，按需启用智能体团队协作来跟踪共享工作。

真实 DSH Web 会话的验证结果见[移植如何验证](#-移植如何验证)，Cursor 能力到 DSH 的对应关系见[运行时映射](./src/dsh.zh.md)。

<a id="quick-start"></a>

## 🚀 快速开始

> [!IMPORTANT]
> 要求 DSH `>=0.4.0-alpha.1`、Node.js `>=24.22.3`。各发布版本支持的 DSH 范围见[兼容性](#compatibility)。

1. **安装插件。**

   ```sh
   dsh plugin --profile web add dsh-pstack
   ```

   也可以在 Web 或 Desktop 的「插件」页面安装。

2. **新建会话。** 如果安装提示需要重启，先重启 DSH。

3. **开始一个任务。** 调用 `/poteto-mode`，描述想实现的功能或要修复的问题。用 `/poteto-help` 查看工作流帮助。

<a id="commands"></a>

## ⌨️ 常用命令

使用 **PStack 技能** 查找并调用手动技能。

<details>
<summary>查看 PStack 技能选择器</summary>

![PStack 技能选择器](./assets/manual-skills-picker.png)

</details>

| 工作流 | 命令 |
|---|---|
| 帮助 | `/poteto-help` |
| 配置角色模型 | `/setup-pstack` |
| 明确需求 | `/reframe`、`/sharpen` |
| 规划与实现 | `/poteto-mode`、`/architect`、`/arena`、`/swarm` |
| 理解与调查 | `/how`、`/why`、`/teach` |
| 验证 | `/create-verification-skill`、`/statechart` |
| 审查与维护 | `/show-me-your-work`、`/reflect`、`/correct`、`/no-prose`、`/no-comments` |

<a id="configuration"></a>

## 🎛️ 配置

打开 **插件 → 已安装插件 → pstack 工作流 → 设置** 页签，配置直接显示在该页签内。

<details>
<summary>查看设置页签中的通用配置</summary>

![设置页签中的通用配置](./assets/plugin-general.png)

</details>

### 工作流开关

| 开关 | 作用 |
|---|---|
| **Poteto 工作流** | 每轮把 `poteto-mode` 规则保留在系统提示里，单次委派与模型发现使用 pstack 的工具。除内置的极简模式和聊天模式外，其他预设均可用。 |
| **智能体团队协作** | 让 `pstack_subagent` 启动团队成员，可在团队任务板上跟踪共享工作。 |

两个开关相互独立，可以同时开启。在模型与推理等级菜单里设置**当前会话**的开关；在插件的 **设置 → 通用** 标签页设置**新会话**的默认值。

**通用**页还可以设置**限制 pstack 子代理显式选择的模型**，默认关闭。新会话开启后，`pstack_subagent` 显式指定的 `provider` 和 `model` 必须是在当前**角色模型**中配置过的一组。省略两项即可继承父代理的模型。已有会话沿用保存的开关值。

开启 Poteto 后，检查点在用户轮次开始时提醒模型遵守工作流。最近一次上报的上下文占用或用户轮数达到各自阈值时首次提醒，之后按设定的轮次间隔重复提醒。压缩成功后重新计数，重新打开会话会接续已保存的进度。可在 **通用** 标签页查看或修改新会话的默认值。

<details>
<summary>查看开关位置与快捷键设置</summary>

**当前会话**

![会话工作流开关](./assets/session-workflow-switches.png)

**快捷键**

在 **设置 → 通用设置 → 快捷键** 中为 **切换 Poteto 工作流** 分配快捷键，即可用键盘切换当前会话的 Poteto 开关。

![切换 Poteto 工作流快捷键](./assets/shortcut-toggle-poteto.png)

</details>

### 角色模型

在 **角色模型** 中为每个角色选择提供方、模型和推理强度，然后保存该行或点击 **全部保存**。也可以通过 **调整预算** 预演并批量应用推理档位。

也可以在会话中运行 `/setup-pstack`，发现可用模型并配置角色。两种方式都保存到 `$DSH_HOME/pstack/models.json`；未配置的角色沿用父会话的模型和推理强度。

<details>
<summary>查看角色模型设置</summary>

![角色模型](./assets/plugin-roles.png)

</details>

<a id="capabilities"></a>

## 🧩 能力

### 🛠️ 插件工具

以下工具由智能体在工作流中调用；日常使用从[上方命令](#commands)开始即可。

| 工具 | 作用 |
|---|---|
| `pstack_subagent` | 按选定的预设、模型和推理强度启动子代理。 |
| `pstack_interrupt` | 中断 pstack 子代理的当前回合。 |
| `pstack_models` | 列出本部署实际提供的提供方、模型和推理档位。 |
| `pstack_roles` | 报告每个角色已配置的路由，以及各路由的可用推理档位和默认值。 |

### 🎭 Agent 预设

随包提供三个委派子代理预设。调用 pstack 技能时，无需切换父会话的预设。

| 预设 | 用途 |
|---|---|
| `poteto-agent` | 实现型子代理，注入 pstack 人格和 `poteto-mode` 指令。 |
| `comment-sicko` | 只读评论评审子代理，报告删除目标和 `MUST KILL` 符号。 |
| `readonly` | 带只读沙箱的研究子代理，用于检查和取证。 |

### 📚 额外技能

这些技能为 pstack 补充文档编写、项目维护和证据采集工作流。

| 技能 | 使用场景 |
|---|---|
| `writing-for-agents` | 编写或评审技能，以及 `AGENTS.md`、`CLAUDE.md` 等智能体指令。 |
| `deslop` | 在不改变行为的前提下，清理 diff 中多余的注释、防御性代码、类型断言和嵌套。 |
| `control-ui` | 操作本地 Web、IDE 或 Electron 界面，采集视觉或可访问性证据。 |
| `control-cli` | 操作交互式 CLI 或 TUI，采集终端操作记录或性能证据。 |
| `domain-modeling` | 厘清领域术语，更新术语表，记录架构决策背后的取舍。 |
| `setup-project-docs` | 建立架构文档和查阅项目术语表、决策记录的指引，并把随包的 `domain-modeling` 技能复制进项目。 |
| `docs-drift` | 巡检持续维护的文档，修复获批的漂移、冗余和无依据表述。 |

## 🔌 可选 DSH 插件

在 **插件 → 已安装插件 → pstack 工作流 → 设置 → 推荐插件** 中按需启用。**全部启用** 只作用于 **推荐** 组：工作树与 PR、历史会话。

<details>
<summary>查看推荐插件设置</summary>

![推荐插件](./assets/plugin-recommended.png)

</details>

| 使用场景 | 插件 | 能力 |
|---|---|---|
| 工作树与 GitHub PR | `@deepseek-ai/dsh-experimental-forge-bundle` | 提供工作树工具，以及 PR、检查和 diff 面板。GitHub 状态需要已登录的 `gh`。 |
| 历史会话 | `@deepseek-ai/dsh-experimental-session-search` | 搜索和读取与当前会话工作目录完全相同的历史会话，包括子代理会话。 |
| 持久终端 | `@deepseek-ai/dsh-experimental-terminal-bundle` | 为 CLI 和 TUI 验证提供持久终端与 REPL 会话。 |

这些可选插件随 DSH 提供，也可在**插件**页启用，并按提示重启。运行环境要求见各插件帮助；能力不可用时的处理见 [DSH 适配文档](./src/dsh.zh.md)。

## 🧪 移植如何验证

[验证结果](./playground/results/README.md)使用 `dsh-web-profile-playground@0.2.0` 为每个目标和场景准备隔离的 DSH Web worker。原版的 `native/base`、`native/render`、`adapted/base`、`adapted/render` 分别映射到 `native`、`native-render`、`adapted`、`adapted-render`；render 目标安装 `@changfenhuang/dsh-genui@0.23.1`。每个场景记录最近验证日期、结论和截图；复现时按[运行指南](./playground/docs/run.md)使用 `playground:prepare`，或使用手动的 `playground:open/reset/close`、`playground:ui:open/reset/close`。新版本发布不代表所有场景都已重跑。

<a id="limitations"></a>

## ⚠️ 适配边界

以下是与在 Cursor 中运行 pstack 时的主要差异。

| 领域 | DSH 中的处理方式 |
|---|---|
| Cursor 云端服务 | 不提供 Cursor Automations、webhook、`SendToUser`、云代理和持久 Projects。本地任务使用工作树或本地调度；必须依赖 Cursor 云服务的步骤会跳过。 |
| Bugbot | 无法启动、配置或等待 Bugbot。已有的 Bugbot 评论仍可作为 PR 评审处理。 |
| PR 工作流 | 智能体通过 `gh` 和 Git 命令操作；可选 forge 插件提供工作树工具与 PR 面板。 |
| 图表与媒体 | 标准 DSH 内联显示图片和 SVG；Mermaid 保留为文本，音频和视频显示为文件卡片。需要生成文件时使用项目工具或外部渲染器，实测见[视频播放结果](./playground/results/inline-video-playback/result.md)。 |

## ❓ 常见问题

<details>
<summary><strong>预设名称显示为英文</strong></summary>

在 **设置 → 通用 → 语言** 中把语言切换为中文，然后重启 DSH。语言行可能已经显示中文，因为它跟随浏览器。重新选择一次中文，会写入预设名称在宿主启动时读取的语言偏好。

</details>

<details>
<summary><strong>模型偶尔选错工具或读错路径</strong></summary>

先重试该步骤。反复出现时，提交模型行为报告，附上命令或提示词、重试结果和出现频率。适配可以减少这类误选，但无法保证模型始终遵循指令。

</details>

<details>
<summary><strong>升级后旧会话无法加载</strong></summary>

如果错误提到 `poteto/mode` 事件，打开 **插件 → 已安装插件 → pstack 工作流 → 设置 → 修复 → 扫描并修复**。扫描会话、选择受影响项并确认加入修复队列，然后重启 DSH 完成修复。

![修复标签页](./assets/plugin-repair.png)

</details>

<details>
<summary><strong>在线更新失败，或更新后预设没有激活</strong></summary>

在 DSH 中在线更新插件时，如果新版本改变了依赖的安装位置，热更新可能继续使用旧路径，导致预设激活失败，DSH 随后恢复旧版本。数据不会丢失。

如果更新提示需要重启，完全退出 DSH（包括系统托盘）再重新打开。如果 DSH 已经恢复旧版本，重新执行更新，或者手动运行 `dsh plugin --profile <name> add dsh-pstack`，然后完全退出 DSH 再打开。更新前结束正在使用 pstack 预设的会话，可以避免热更新停在需要重启的状态。

</details>

<details>
<summary><strong>插件市场提示宿主兼容性风险</strong></summary>

dsh-pstack 的 DSH 相关包的 peer 版本固定为构建时的 DSH 基线。部分市场工具会把 peer 版本和当前运行的 DSH 版本逐个比较，并提示宿主兼容性风险。DSH 在插件声明了 DSH 版本范围时按该范围判断兼容性，因此该提示不会阻止安装和使用。实际支持的 DSH 范围见[兼容性](#compatibility)。

</details>

## 📦 兼容性

<a id="compatibility"></a>

下表按支持的 DSH 范围分组，列出各 dsh-pstack 发布版本及其打包的 pstack 版本。

**DSH `>=0.4.0-alpha.1`**

| dsh-pstack 发布版本 | pstack 版本 |
|---|---|
| `0.8.0` | `0.15.51` |
| `0.7.0` | `0.15.51` |
| `0.7.0-rc.1` | `0.15.51` |

**DSH `>=0.3.0-alpha.1`**

| dsh-pstack 发布版本 | pstack 版本 |
|---|---|
| `0.6.1` | `0.15.51` |
| `0.6.0` | `0.15.51` |

**DSH `>=0.2.3-alpha.3`**

| dsh-pstack 发布版本 | pstack 版本 |
|---|---|
| `0.6.0-rc.3` | `0.15.51` |
| `0.6.0-rc.2` | `0.15.49` |

更早的 DSH 基线移到[兼容历史](./docs/compatibility-history.zh.md)。

升级插件后也会自动弹出一次更新说明。各版本发布说明也可在 [GitHub Releases](https://github.com/l246804/dsh-pstack/releases) 查看，或在插件内打开 **插件 → 已安装插件 → pstack 工作流 → 设置 → 发布说明** 回看。

<details>
<summary>查看发布说明截图</summary>

**升级后自动弹出**

![升级后的发布说明弹窗](./assets/release-notes-dialog.png)

**设置页签中的发布说明标签页**

![设置中的发布说明标签页](./assets/plugin-release-notes.png)

</details>

## 🔗 友情链接

- [LinuxDo - 新的理想型社区](https://linux.do/)

## 🤝 参与贡献

环境、PR 检查、提交与本地化规则、合并要求见 [CONTRIBUTING.zh.md](./CONTRIBUTING.zh.md)。报告问题时请附 DSH 版本、dsh-pstack 版本，以及出问题的命令或会话。

## 💛 鸣谢

- [pstack](https://github.com/cursor/plugins/tree/main/pstack)，由 Lauren Tan 与 Cursor 团队设计并开源，是本项目的工作流基础。
- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)，由 DeepSeek 团队开发，是本插件的运行平台。
- [cursor-team-kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit)，是 vendored `deslop`、`control-ui` 与 `control-cli` 技能的来源。
- [mattpocock/skills](https://github.com/mattpocock/skills)，是 vendored `writing-for-agents` 和 `domain-modeling` 技能的来源。

随包第三方技能的来源版本见 [`skills/skills-lock.json`](./skills/skills-lock.json)。本项目是社区移植，不是 Cursor 或 DeepSeek 官方发行。

## ☕ 赞助

如果这个项目为你节省了时间，欢迎请我喝杯咖啡。

<details>
<summary>赞助码</summary>

| 微信 | 支付宝 |
| :---: | :---: |
| <a href="./assets/sponsor-wechat.png"><img src="./assets/sponsor-wechat.png" width="150" alt="微信赞赏码" /></a> | <a href="./assets/sponsor-alipay.png"><img src="./assets/sponsor-alipay.png" width="150" alt="支付宝收款码" /></a> |

</details>

## 📄 许可证

本仓原创代码与文档采用 [MIT License](./LICENSE) © [leiwang](https://github.com/l246804)。随包发布的 pstack 和第三方技能沿用各自的上游许可证。第三方技能的版权声明见 [NOTICE](./NOTICE)。
