# DSH 装配核查

核查运行时为 `0.2.3-alpha.3`。版本下限见 `package.json`，编译依赖见 `pnpm-workspace.yaml`。本页记录当前装配结论；能力替换证据见 [native/dsh-evidence.md](../native/dsh-evidence.md)。

## 支持要求

- Client 使用 `dsh-client-ui-primitives/client` 与 `dsh-client-ui-slots/client` 的正式入口，按宿主 React 19 类型编译；这两个 `/client` 导出要求 alpha.3。
- Poteto 限制直接向 `ToolsService.restrict` 提交 `subagent`、`subagent_fork`。alpha.3 支持在工具注册前声明限制，并将其应用于 PTC 的程序绑定；PTC 顶层工具目录只有 `run_code`，不能据此判断程序绑定是否存在。
- `engines.dsh` 因上述接口要求设为 `>=0.2.3-alpha.3`。包版本与已发布兼容表由发布流程维护。

## 根补丁逐行结论

以下 34 行的插件入口均可解析；配置通过对应插件导出的 `Config` 或本仓配置解析器核查，无配置行按默认装配检查。表中省略官方包的 `@deepseek-ai/` 前缀。三组技能目录由实际安装后的插件加载验证；含 `!!js` 的表达式在 schema 检查中仅作为字符串处理。

| 行 id | 插件 | 当前结论 |
| --- | --- | --- |
| `pstack` | `dsh-pstack` | 根 Remote 和用户目录服务正常挂载。 |
| `pstack-skills` | `dsh-skill-filesystem` | `providerName`、默认根禁用、监听禁用和 `dist/pstack/skills` 目录有效。 |
| `pstack-vendored-skills` | `dsh-skill-filesystem` | 独立 provider 与 `dist/skills/vendored` 目录有效。 |
| `pstack-authored-skills` | `dsh-skill-filesystem` | 独立 provider 与 `dist/skills/authored` 目录有效。 |
| `pstack-models` | `dsh-pstack/models` | `llm`、`tools` 注入与工具注册契约有效。 |
| `pstack-role-service` | `dsh-pstack/role-service` | `llm`、`typert`、`pstackHome` 注入有效；真实 UI 可读取角色。 |
| `pstack-role-catalog` | `dsh-pstack/role-catalog` | 角色工具注册和模型目录契约有效。 |
| `pstack-subagent` | `dsh-pstack/subagent` | `provider: spawn`、`maxDepth: 2` 与官方委派服务契约有效。 |
| `pstack-poteto-toggle` | `dsh-pstack/poteto-toggle` | 提示、投影、sidecar 服务有效；限制覆盖 native/PTC，支持延迟注册和插件重载。 |
| `preset-poteto-agent` | `dsh-pstack/preset` | preset id、排序、文案和子插件组合有效。 |
| `preset-poteto-agent/persona` | `dsh-persona` | `prefix` 仍接入系统提示。 |
| `preset-poteto-agent/tool-bash` | `dsh-tool-bash` | 非 Windows 分支与 shell 服务组合有效。 |
| `preset-poteto-agent/tool-pwsh` | `dsh-tool-pwsh` | Windows 分支入口和配置有效；未做 Windows 运行验证。 |
| `preset-poteto-agent/tool-fs` | `dsh-tool-fs` | 默认可编辑；`applyPatch` 随 `edit` 默认启用，提供 `apply_patch`。 |
| `preset-poteto-agent/tool-fs-search` | `dsh-tool-fs-search` | `sampleOverCapGlobResults: false` 有效，工具名仍为 `glob`、`grep`。 |
| `preset-poteto-agent/tool-todo` | `dsh-tool-todo` | `allowParallelInProgress: true` 有效。 |
| `preset-poteto-agent/tool-jobs` | `dsh-tool-jobs` | `jobs`、提示和工具服务依赖仍由宿主提供。 |
| `preset-poteto-agent/tool-web` | `dsh-tool-web` | `fetch: true`、`searchTimeoutMs: 60000` 有效。 |
| `preset-poteto-agent/pstack-subagent` | `dsh-pstack/subagent` | 委派配置与根工具一致，保留本插件的路由权限边界。 |
| `preset-comment-sicko` | `dsh-pstack/preset` | preset id、排序、文案和子插件组合有效。 |
| `preset-comment-sicko/persona` | `dsh-persona` | 评论审阅提示仍由 `prefix` 提供。 |
| `preset-comment-sicko/tool-bash` | `dsh-tool-bash` | 非 Windows 分支与 shell 服务组合有效。 |
| `preset-comment-sicko/tool-pwsh` | `dsh-tool-pwsh` | Windows 分支入口和配置有效；未做 Windows 运行验证。 |
| `preset-comment-sicko/tool-fs` | `dsh-tool-fs` | `write: false`、`edit: false` 同时阻止 `apply_patch` 注册。 |
| `preset-comment-sicko/tool-fs-search` | `dsh-tool-fs-search` | 搜索配置及工具名有效。 |
| `preset-comment-sicko/pstack-subagent` | `dsh-pstack/subagent` | 委派配置与根工具一致。 |
| `preset-readonly` | `dsh-pstack/preset` | preset id、排序、文案和子插件组合有效。 |
| `preset-readonly/persona` | `dsh-persona` | 只读研究提示仍由 `prefix` 提供。 |
| `preset-readonly/tool-bash` | `dsh-tool-bash` | 非 Windows 分支与 shell 服务组合有效，写入限制由只读策略承担。 |
| `preset-readonly/tool-pwsh` | `dsh-tool-pwsh` | Windows 分支入口和配置有效；未做 Windows 运行验证。 |
| `preset-readonly/tool-fs` | `dsh-tool-fs` | `write: false`、`edit: false` 同时阻止 `apply_patch` 注册。 |
| `preset-readonly/tool-fs-search` | `dsh-tool-fs-search` | 搜索配置及工具名有效。 |
| `preset-readonly/pstack-subagent` | `dsh-pstack/subagent` | 委派配置与根工具一致。 |
| `preset-readonly/readonly-policy` | `dsh-pstack/readonly` | `SandboxPolicyScope` 接口及只读策略测试通过。 |

宿主 base/preset 组合仍提供 `tools`、`fs`、`shell`、`shellEnv`、`subprocess`、`workingDirectory`、`systemPrompt`、`jobs`、`web`、`agents`、`subagents` 等依赖。官方 Web 装配将 slots/primitives/dockkit 作为 immediate 插件在 renderer 前加载；本包 `dsh.client.inject: []` 与 Client 的 `remote`、`slots`、`locale` 服务依赖仍成立。bundle 的依赖包归属规则不改变本补丁的官方包解析；本包随包依赖不是插件行。

## 官方变更落点

评估来源是目标运行时 `docs/upgrade-guide/README.md` 中 `v0.2.3-alpha.2` 一站的全部 30 项说明。分组结论如下：

| 说明主题 | 本仓结论 |
| --- | --- |
| tool-registry-roots | 改用注册前限制；测试采用正式 native/PTC registry；两套适配答案和译文区分直接调用、经其他工具调用与无可用入口。 |
| client-packages-dynamic-plugins、react-19-client-runtime | 使用正式 `/client` 入口并同步 React 类型；UI 已实测。 |
| apply-patch-default-on、bundle-row-package-selection | 逐行核查如上，补丁无需修改。 |
| factory-content-roots、hoc-slot-children-outlet、list-item-roots、slot-class-name-props | 本仓使用标准组件与 slot 扩展，未实现受影响的列表/包装器协议；弹窗和开关实测正常。 |
| responsive-standard-props、theme-standard-prop、general-settings-group-slots、session-panel-indicators、conversation-focus-kinds | 未自行构造新增标准 props，也未使用变化的 focus、设置组或状态指示入口。 |
| sqlite-event-rows | 官方默认持久化仍为 JSONL；本仓日志修复和 playground 日志读取未启用实验性 SQLite。 |
| invalid-tool-arguments-code、time-context-reminder | 本仓不按旧错误码或时间提醒前缀解析模型结果。 |
| cordis-inspect-providers-host-runner、sdk-cordis-inspect、headless-session-preset | 未引用移除的 inspect 入口，也未依赖 headless 隐含 preset。 |
| office-tools-renamed-document | 本仓未声明 office 工具或包，不需要改名。 |
| forge-local-changes-head、forge-review-lists-host-scope、forge-viewer-list-rows、workspace-changes-timeout | forge 是可选推荐，本仓没有调用这些界面或本地变更接口。 |
| cua-macos-show、cua-windows-partial-observations、windows-cua-identities、desktop-channel-convergence | CUA 是可选推荐；同步 macOS/原生 Windows 平台文案，不依赖具体动作或 observation 结构。 |
| voice-input-cloud-default | 本仓没有语音输入配置或实现。 |

## 客户端实现复核

- React 与 React DOM 保持由宿主提供，构建外部化；源码没有使用 React 19 移除的渲染 API、旧 context、字符串 ref 或函数组件 `defaultProps`。`useRef` 均有初始值，类型检查使用 React 19。
- 按钮、开关、复选框、标签、状态、选项卡、Tooltip、Modal、Toast 和图标均复用官方 primitives。本地组件保留组合和业务文案；角色及预算使用原生 `select`，官方导出尚无同等的通用选择控件。
- 官方 `Modal` 维护最新关闭回调、键盘行为和焦点栈。配置页不再用 ref/effect 镜像关闭状态，预算弹窗不再自行恢复焦点；配置页的“放弃修改”同时卸载两层 Modal，仍需在退出后用官方 `focusWithoutRing` 将焦点返回配置按钮。
- 官方只导出 `Toast` 组件，未提供函数式通知服务；现有通知入口通过 `createRoot` 渲染该组件。角色草稿、多路由选择和预算预览属于本插件业务，不与官方文本/凭据设置表单重复。
- 响应式、主题和文档标准 hooks 由宿主 slot 提供。本仓未手工构造完整标准 props、注册私有主题源或自行监听媒体查询，无须添加对应替身或迁移逻辑。

## 验证范围

- `vp run ci` 覆盖格式、lint、两套类型检查、320 项测试、构建、工具声明、缺口场景契约与生成树一致性；`pnpm peers check`、`vp run native:generate:check` 通过。
- 包装工具的 schema、默认值、提示及返回契约由 `src/tests/dsh-tool-contract.test.ts` 对目标版本核查，已有差异清单仍成立。
- 对生成树的技能、agent、guide 共 146 个 Markdown 文件复核缺口映射。四条 confirmed 缺口的状态不变；标准/cordis 的 `workflow` 与 PTC 禁用该工具的装配区别已写入缺口证据。
- Linux Docker playground 使用 alpha.3 实际安装本包，12 个顶层组件启用；验证配置页、角色草稿与确认、预算预览、修复入口、默认开关和会话开关。客户端精简后复测 Esc 关闭、取消保留草稿、放弃后进入预算、放弃后退出配置及各路径的焦点返回；操作未产生 React 错误或警告。
- 未调用模型，未重跑需要模型的缺口场景；未实测 Windows/macOS 桌面控制。配置 schema 核查不等于所有子 preset 的真实模型运行验证。
