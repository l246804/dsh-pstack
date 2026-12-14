# DSH 装配核查

核查运行时为 `0.3.0-alpha.1`。版本下限见 `package.json`，编译依赖见 `pnpm-workspace.yaml`。本页记录当前装配结论。能力替换证据见 [native/dsh-evidence.md](../native/dsh-evidence.md)。

## 支持要求

- Client 使用 `dsh-client-ui-primitives/client` 与 `dsh-client-ui-slots/client` 的正式入口，按宿主 React 19 类型编译；这两个 `/client` 导出自 alpha.3 起提供。
- Poteto 限制直接向 `ToolsService.restrict` 提交 `subagent`、`subagent_fork` 及其模型发现工具 `list_subagent_models`。自 alpha.3 起支持在工具注册前声明限制，并将其应用于 PTC 的程序绑定；PTC 顶层工具目录只有 `run_code`，不能据此判断程序绑定是否存在。
- 四个 pstack 工具在 `0.3.0-alpha.1` 的类型下声明 `host: "independent"`，按宿主服务管理模型、角色和子代理。`host` 在 `v0.2.3-alpha.4` 的 `exec-host-rename` 中取代 `environment`。未声明 `host` 的工具按仅本地处理，调用目标为其他主机时以 `HOST_UNSUPPORTED` 失败。会话切换执行主机或 PTC 调用继承非本地主机时，四个工具仍可调度。
- `engines.dsh` 的下限是 `0.3.0-alpha.1`，由 `host` 字段契约决定。包版本与已发布兼容表由发布流程维护。

## 根补丁逐行结论

根补丁 34 行的插件入口均可解析。配置通过对应插件导出的 `Config` 或本仓配置解析器核查，无配置行按默认装配检查；三组技能目录由实际安装后的插件加载验证。同结论的行按 `preset-*` 归组，`preset-*` 指 `preset-poteto-agent`、`preset-comment-sicko`、`preset-readonly` 三条同名子行。表中省略官方包的 `@deepseek-ai/` 前缀，含 `!!js` 的表达式在 schema 检查中仅作为字符串处理。

补丁行引用的 `@deepseek-ai/dsh-persona`、`@deepseek-ai/dsh-skill-filesystem` 和 `@deepseek-ai/dsh-tool-*` 由 DSH 宿主提供。新增或替换行时按宿主包清单核对包名与入口。`pnpm peers check` 检查工作区依赖图中的 peer 缺失和版本不匹配。

| 行 id | 插件 | 当前结论 |
| --- | --- | --- |
| `pstack` | `dsh-pstack` | 根 Remote 和用户目录服务正常挂载。 |
| `pstack-skills`、`pstack-vendored-skills`、`pstack-authored-skills` | `dsh-skill-filesystem` | 三个独立 provider 与其 `dist/pstack/skills`、`dist/skills/vendored`、`dist/skills/authored` 目录有效；各自 `providerName`、默认根禁用、监听禁用成立。 |
| `pstack-models` | `dsh-pstack/models` | `llm`、`tools` 注入与工具注册契约有效。 |
| `pstack-role-service` | `dsh-pstack/role-service` | `llm`、`typert`、`pstackHome` 注入有效；真实 UI 可读取角色。 |
| `pstack-role-catalog` | `dsh-pstack/role-catalog` | 角色工具注册和模型目录契约有效。 |
| `pstack-subagent` | `dsh-pstack/subagent` | `provider: spawn`、`maxDepth: 2`、装载期深度能力检查与 `systemPrompt` 深度提示均与官方委派服务契约一致。 |
| `pstack-poteto-toggle` | `dsh-pstack/poteto-toggle` | 提示、投影、sidecar 服务有效；限制覆盖 native/PTC，支持延迟注册和插件重载。 |
| `preset-poteto-agent`、`preset-comment-sicko`、`preset-readonly` | `dsh-pstack/preset` | 三个 preset 的 id、排序、文案和子插件组合有效。 |
| `preset-*/persona` | `dsh-persona` | 实现、评论审阅和只读研究三段 `prefix` 均接入系统提示。 |
| `preset-*/tool-bash` | `dsh-tool-bash` | 非 Windows 分支与 shell 服务组合有效；readonly 的写入限制由只读策略承担。 |
| `preset-*/tool-pwsh` | `dsh-tool-pwsh` | Windows 分支入口和配置有效；未做 Windows 运行验证。 |
| `preset-*/tool-fs` | `dsh-tool-fs` | poteto-agent 默认可编辑，`applyPatch` 随 `edit` 默认启用；另两个以 `write: false`、`edit: false` 同时阻止 `apply_patch` 注册。 |
| `preset-*/tool-fs-search` | `dsh-tool-fs-search` | `sampleOverCapGlobResults: false` 有效，工具名仍为 `glob`、`grep`。 |
| `preset-poteto-agent/tool-todo` | `dsh-tool-todo` | `allowParallelInProgress: true` 有效。 |
| `preset-poteto-agent/tool-jobs` | `dsh-tool-jobs` | `jobs`、提示和工具服务依赖仍由宿主提供。 |
| `preset-poteto-agent/tool-web` | `dsh-tool-web` | `fetch: true`、`searchTimeoutMs: 60000` 有效。 |
| `preset-*/pstack-subagent` | `dsh-pstack/subagent` | 委派配置与根工具一致；poteto-agent 保留本插件的路由权限边界。 |
| `preset-readonly/readonly-policy` | `dsh-pstack/readonly` | `SandboxPolicyScope` 接口及只读策略测试通过。 |

宿主 base/preset 组合仍提供 `tools`、`fs`、`shell`、`shellEnv`、`subprocess`、`workingDirectory`、`systemPrompt`、`jobs`、`web`、`agents`、`subagents` 等依赖。官方 Web 装配将 slots/primitives/dockkit 作为 immediate 插件在 renderer 前加载；本包 `dsh.client.inject: []` 与 Client 的 `remote`、`slots`、`locale` 依赖仍成立。依赖包归属规则不改变官方包解析，随包依赖不是插件行。

## 官方变更落点

评估来源是目标运行时 `docs/upgrade-guide/README.md` 中 `v0.2.3-alpha.4` 一站的 22 项说明，以及已打包的工具和服务源码。`0.3.0` 无独立站点目录，`v0.2.3-alpha.4` 即从 `0.2.3-alpha.3` 下限到 `0.3.0-alpha.1` 的唯一新增站。

| 说明主题 | 本仓结论 |
| --- | --- |
| exec-host-rename、exec-host-ssh-bootstrap-settings、exec-host-ssh-node-runtime | 唯一命中源码的项。`ToolDefinition.environment` 改名为 `host`，四个工具已迁移。根补丁不引用 `dsh-exec-host*`、`dsh-tool-exec-host` 或 `dsh-fs-exec-host` 包名。`minimumReleaseAgeExclude` 中的 `dsh-fs-env` 条目随该包退出依赖图被移除，本仓解析图中没有对应的 `dsh-fs-exec-host`。SSH 主机默认 Node 准备由宿主提供，本仓无 SSH 配置行。 |
| agent-creation-registry、declarative-agent-config | 本仓不调用 `ctx.agentLoop.createAgent`，也不提供 `config.agents` 或 `agent-loop/config-start-failed` 监听。`ctx.agents` 的 `list`、`get` 与 `turnBoundaryOf` 仍由宿主提供，Poteto 的 Agent 与维护服务继续使用。 |
| subagent-continuable-provider、ptc-bootstrap-protocol | 本仓不实现 `SubagentProvider`，只通过 `subagents.startActivation` 调用宿主 `spawn` 提供方。目标管理器已用 `continuable: true` 与 `inheritsParentContext` 声明，`prepareContinuable` 已删除且本仓无引用。无自定义 PTC `bootstrapPath`。 |
| projection-cache-cached-snapshot-options、session-state-map、session-projection-stopped-units、session-projection-publication、session-data-service-binding | Poteto 投影只注册 `key`、`stateVersion`、`stateSchema`、`init`、`apply` 与 `wire` 的 `viewSchema`、`view`，恒等 `apply` 不受停止单元与逐帧发布影响。本仓未调用 `evaluateState`、checkpoint 方法、`cachedPredecessorTitle` 或 `ArraySessionData` 构造。注册表无 `sessionData` 提供方时不激活，官方 base 组合已挂载提供方。 |
| session-panel-activities-api | 本仓未注册 `sessionActivities`，未从 `dsh-client-ui-session-panel/client`、`dsh-client-ui-jobs/client` 或 `dsh-client-ui-agent-team/client` 导入已删除的内部组件类型。Client 仅使用 conversation、model-selection、renderer、settings、slots 与 plugin-manager 入口。 |
| forge-tool-missing-failure、forge-viewer-list-queries、deepseek-chat-import-bundle-retired、app-cast-frame-rate、cua-macos-window-watches、cua-windows-user-active、pi-ai-1-9-model-catalog、unrecorded-session-preset、working-directory-context-plugin | forge 与 app-cast 为可选推荐，本仓组合不挂载；DeepSeek 会话导入与 CUA 同样不在本仓组合内，代码与客户端没有引用其字段、参数或错误码。模型目录移除的 ID 若被已保存角色引用，需重选路由，由宿主目录决定。无预设记录的会话在 Web 首轮记录预设，Poteto 按会话头预设与 sidecar 解析，未依赖 `agent-preset/locked`。`dsh-working-directory-context` 由官方 base 组合挂载，根补丁只引用宿主提供的工具包，无需新增行。 |

原 alpha.3 下限来自 `v0.2.3-alpha.2` 的迁移核查。30 项说明的结论如下。

| 说明主题 | 本仓结论 |
| --- | --- |
| tool-registry-roots | 改用注册前限制；测试用正式 native/PTC registry；两套答案与译文区分直接调用、经其他工具调用与无可用入口。 |
| client-packages-dynamic-plugins、react-19-client-runtime | 使用正式 `/client` 入口并同步 React 类型；UI 已实测。 |
| apply-patch-default-on、bundle-row-package-selection | 逐行核查如上，补丁无需修改。 |
| factory-content-roots、hoc-slot-children-outlet、list-item-roots、slot-class-name-props | 用标准组件与 slot 扩展，未实现受影响的列表/包装器协议；弹窗和开关实测正常。 |
| responsive-standard-props、theme-standard-prop、general-settings-group-slots、session-panel-indicators、conversation-focus-kinds | 未构造新增标准 props，未使用变化的 focus、设置组或状态指示入口。 |
| sqlite-event-rows | 默认持久化仍为 JSONL；本仓日志修复和 playground 读取未启用实验性 SQLite。 |
| invalid-tool-arguments-code、time-context-reminder | 本仓不按旧错误码或时间提醒前缀解析模型结果。 |
| cordis-inspect-providers-host-runner、sdk-cordis-inspect、headless-session-preset | 未引用移除的 inspect 入口，也未依赖 headless 隐含 preset。 |
| office-tools-renamed-document | 本仓未声明 office 工具或包，不需要改名。 |
| forge-local-changes-head、forge-review-lists-host-scope、forge-viewer-list-rows、workspace-changes-timeout | forge 是可选推荐，本仓未调用这些界面或本地变更接口。 |
| cua-macos-show、cua-windows-partial-observations、windows-cua-identities、desktop-channel-convergence | CUA 是可选推荐；已同步平台文案，不依赖具体动作或 observation 结构。 |
| voice-input-cloud-default | 本仓没有语音输入配置或实现。 |

## 客户端实现复核

- React 与 React DOM 由宿主提供并外部化；源码未用 React 19 移除的 API、旧 context、字符串 ref 或 `defaultProps`，`useRef` 均有初始值，类型检查用 React 19。
- 按钮、开关、复选框、标签、状态、选项卡、Tooltip、Modal、Toast、图标复用官方 primitives；角色与预算用原生 `select`，官方尚无同等通用选择控件。
- 官方 `Modal` 维护关闭回调、键盘行为和焦点栈。配置页不再镜像关闭状态，预算弹窗不再恢复焦点；配置页“放弃修改”卸载两层 Modal 后仍需用官方 `focusWithoutRing` 返回焦点。
- 官方只导出 `Toast` 组件，通知入口通过 `createRoot` 渲染它；角色草稿、多路由和预算预览属于本插件业务。
- 响应式、主题和文档标准 hooks 由宿主 slot 提供；本仓未构造完整标准 props、私有主题源或媒体查询监听。

## 验证范围

- `vp run ci` 通过。[自动检查范围](./architecture.md#验证分层)
- 包装工具的 schema、默认值、提示及返回契约由 `src/tests/dsh-tool-contract.test.ts` 对目标版本核查，差异清单仍成立。
- 上一基线（四个工具声明 `environment`）的同一 tarball 构建产物分别接入 alpha.3 和 alpha.4 的注册表。四个工具均能注册并通过调度准备，模型与角色发现调用成功。alpha.4 另用模拟非本地目标验证切换执行主机与 PTC 嵌套调度。
- 生成树的技能、agent、guide 共 147 个 Markdown 在上一基线复核缺口映射。本次以 `0.3.0-alpha.1` 的类型、已装包与升级说明重扫四条 confirmed 缺口的证据与可达性，未发现改判，缺口状态不变。
- 上次基线升级在 Linux Docker playground 用 alpha.3 完成真实安装和客户端验证。覆盖 12 个顶层组件的启用、配置页、角色草稿与确认、预算预览、修复入口和会话开关，以及弹窗关闭和焦点返回。测试中无 React 错误或警告。
- 本次 `0.3.0-alpha.1` 核查使用发布包类型、工具契约测试与配置 schema。模型驱动的缺口场景、非本地执行主机的调度、真实 SSH 和桌面控制没有重跑。
